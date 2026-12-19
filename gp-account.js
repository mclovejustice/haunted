// Ghost Planner accounts: sign-in, sync across devices, dashboard and visitor reviews.
// Shared by ghostplanner.app (uk) and usghostplanner.com (us). Needs gp-config.js and gp-store.js first.
// Everything the visitor typed is shown with textContent, never innerHTML.
(function(){
  'use strict';
  const C = window.GP_CONFIG || {};
  const S = window.GP_STORE;
  if(!S || !C.url || !C.key) return; // not configured: the site keeps working for guests
  const SITE = S.site, ROOT = C.root || '/', APP = () => window.GP_APP || null;
  const SDK = ROOT + 'vendor/supabase-js-2.120.1.js';
  const T = SITE === 'uk'
    ? {brand:'Ghost Planner', other:'US Ghost Planner', otherUrl:'https://usghostplanner.com', journal:ROOT + '#journal', place:'place', trip:'road trip', colour:'#15283b'}
    : {brand:'GhostPlanner US', other:'Ghost Planner UK', otherUrl:'https://ghostplanner.app', journal:ROOT + '#journal', place:'place', trip:'road trip', colour:'#1f6f78'};
  const EXP = {none:'Nothing unusual', unsure:'Not sure', unexplained:"Something I can't explain"};
  const STATUS = {pending:'Waiting for moderation', approved:'Published', rejected:'Not published'};
  const REVIEW_COLS = 'id,site,venue_id,alias,rating,experience,story,status,updated_at';
  document.documentElement.classList.add('gp-site-' + SITE);

  // ── small helpers ──
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    for(const [k, v] of Object.entries(attrs || {})){
      if(v == null || v === false) continue;
      if(k === 'class') el.className = v;
      else if(k === 'text') el.textContent = v;
      else if(k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if(k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for(const kid of kids.flat()) if(kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const venue = id => S.venue(Number(id));
  function placeUrl(l){
    if(!l) return ROOT;
    try { if(SITE === 'uk' && typeof placePath === 'function') return placePath(l); } catch(e){}
    try { if(SITE === 'us' && typeof locationPath === 'function') return ROOT + locationPath(l.id); } catch(e){}
    return ROOT + '?' + (SITE === 'uk' ? 'location=' : 'venue=') + l.id;
  }
  function toast(title, msg){
    const a = APP(), open = document.querySelector('dialog.gp-dialog[open]');
    if(a && a.toast && !open) return a.toast(title, msg);
    let t = $('#gpToast');
    if(!t){ t = h('div', {id:'gpToast', class:'gp-toast', role:'status', 'aria-live':'polite'}); }
    (open || document.body).append(t); // inside an open dialog, or it would sit behind it
    t.replaceChildren(h('b', {text:title}), msg ? h('span', {text:msg}) : '');
    t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 4200);
  }
  const fmtDate = d => { try { return new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString(SITE === 'uk' ? 'en-GB' : 'en-US', {day:'numeric', month:'short', year:'numeric'}); } catch(e){ return d; } };
  const monthYear = d => { try { return new Date(d).toLocaleDateString(SITE === 'uk' ? 'en-GB' : 'en-US', {month:'long', year:'numeric'}); } catch(e){ return ''; } };
  const isNetwork = err => !err || !err.code || /fetch|network|timeout|abort/i.test(err.message || '') ;
  const timeout = (ms = 15000) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;
  function stars(n, cls = 'gp-stars'){ const s = h('span', {class:cls, role:'img', 'aria-label':`${n} out of 5 stars`}); s.textContent = '★'.repeat(n) + '☆'.repeat(5 - n); return s; }
  function download(name, data){
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
    const a = h('a', {href:url, download:name}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ── dialogs ──
  function dialog(title, build, {wide, onclose} = {}){
    const d = h('dialog', {class:'gp-dialog' + (wide ? ' wide' : ''), 'aria-labelledby':'gpDlgTitle'});
    const close = h('button', {class:'gp-x', type:'button', 'aria-label':'Close', onclick:() => d.close()}, '✕');
    const body = h('div', {class:'gp-dlg-body'});
    d.append(close, h('h2', {id:'gpDlgTitle', class:'gp-dlg-title', text:title}), body);
    d.addEventListener('close', () => { d.remove(); onclose && onclose(); });
    d.addEventListener('click', e => { if(e.target === d) d.close(); });
    document.body.append(d);
    build(body, d);
    d.showModal();
    return d;
  }
  function confirmBox(title, text, yes, no = 'Cancel'){
    return new Promise(res => {
      let answer = false;
      dialog(title, (body, d) => body.append(h('p', {text}), h('div', {class:'gp-row'},
        h('button', {class:'gp-btn', type:'button', onclick:() => { answer = true; d.close(); }}, yes),
        h('button', {class:'gp-btn ghost', type:'button', onclick:() => d.close()}, no))), {onclose:() => res(answer)});
    });
  }

  // ── Supabase client, loaded only when someone is signed in, signing in, or coming back from a sign-in ──
  let sb = null, sbLoading = null, user = null, ready = false;
  const params = new URLSearchParams(location.search), hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const authReturn = ['code', 'error', 'error_description', 'error_code'].some(k => params.has(k)) || hashParams.has('access_token') || hashParams.has('error');
  function loadSdk(){
    if(sb) return Promise.resolve(sb);
    if(!sbLoading) sbLoading = new Promise((res, rej) => {
      if(window.supabase && window.supabase.createClient) return res();
      const s = h('script', {src:SDK}); s.onload = res; s.onerror = () => { sbLoading = null; rej(new Error('Sign-in could not load. Check your connection.')); };
      document.head.append(s);
    }).then(() => {
      sb = window.supabase.createClient(C.url, C.key, {auth:{storageKey:S.authKey, flowType:'pkce', persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}});
      return sb;
    });
    return sbLoading;
  }
  function redirectBack(){
    const u = new URL(location.href);
    ['code', 'error', 'error_description', 'error_code', 'state'].forEach(k => u.searchParams.delete(k));
    u.hash = '';
    return u.href;
  }
  function cleanUrl(){
    const u = new URL(location.href); let changed = false;
    ['code', 'error', 'error_description', 'error_code', 'state', 'sb'].forEach(k => { if(u.searchParams.has(k)){ u.searchParams.delete(k); changed = true; } });
    if(/access_token|error_description|error_code/.test(u.hash)){ u.hash = ''; changed = true; }
    if(changed) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  }
  function authErrorText(code, desc){
    desc = String(desc || '').replace(/\+/g, ' ');
    if(/otp_expired|expired/i.test(code + desc)) return 'That sign-in link has expired or has already been used. Ask for a new one.';
    if(/access_denied|cancel/i.test(code + desc)) return 'Sign-in was cancelled. Nothing was changed.';
    if(/flow state|code verifier|both auth code/i.test(desc)) return 'Open the sign-in link in the same browser you asked for it from, or ask for a new one here.';
    return desc ? 'Sign-in did not finish: ' + desc : 'Sign-in did not finish. Please try again.';
  }

  async function startAuth(){
    const urlError = params.get('error_code') || params.get('error') || hashParams.get('error_code') || hashParams.get('error');
    const urlDesc = params.get('error_description') || hashParams.get('error_description');
    const hadCode = params.has('code');
    try { await loadSdk(); }
    catch(e){ if(S.signedIn) setStatus('offline'); return; }
    sb.auth.onAuthStateChange((event, session) => setTimeout(() => onAuth(event, session), 0));
    const {error} = await sb.auth.initialize();
    const {data} = await sb.auth.getSession();
    if(error || urlError){ cleanUrl(); signInDialog(authErrorText(urlError || (error && error.code) || '', urlDesc || (error && error.message))); }
    else if(hadCode && !data.session){ cleanUrl(); signInDialog('Open the sign-in link in the same browser you asked for it from, or ask for a new one here.'); }
    else cleanUrl();
    if(!data.session && S.signedIn){
      // The saved sign-in has run out. Keep unsynced work for this account, show the guest data meanwhile.
      const waiting = S.pending();
      S.leave(waiting === 0);
      reloadApp();
      if(waiting) toast('Signed out', `Sign in again to sync ${waiting} saved ${waiting === 1 ? 'change' : 'changes'}.`);
    }
    ready = true; renderAll();
  }

  async function onAuth(event, session){
    const next = session && session.user;
    if(event === 'SIGNED_OUT' || !next){
      if(user){ user = null; S.leave(true); location.reload(); }
      return;
    }
    const changed = !user || user.id !== next.id;
    user = next;
    if(event === 'TOKEN_REFRESHED' && !changed) return;
    if(S.uid && S.uid !== next.id){ S.leave(false); } // a different person: their caches never mix
    const switched = S.enter(next.id);
    S.cache.user = {name:userName(), email:next.email || '', avatar:(next.user_metadata || {}).avatar_url || ''};
    S.save();
    if(switched) reloadApp();
    renderAll();
    if(changed){ await pull(); maybeImport(); }
  }
  const userName = () => { const m = (user && user.user_metadata) || {}; return m.full_name || m.name || (user && user.email ? user.email.split('@')[0] : 'Ghost hunter'); };

  async function signInGoogle(btn){
    btn && (btn.disabled = true);
    try {
      await loadSdk();
      const {error} = await sb.auth.signInWithOAuth({provider:'google', options:{redirectTo:redirectBack(), queryParams:{prompt:'select_account'}}});
      if(error) throw error;
    } catch(e){ btn && (btn.disabled = false); toast('Google sign-in did not start', e.message || 'Please try again'); }
  }
  async function signInEmail(email, out, btn){
    btn.disabled = true; out.textContent = 'Sending…'; out.className = 'gp-note';
    try {
      await loadSdk();
      const {error} = await sb.auth.signInWithOtp({email, options:{emailRedirectTo:redirectBack(), shouldCreateUser:true}});
      if(error) throw error;
      out.className = 'gp-note ok';
      out.textContent = `We sent a sign-in link to ${email}. Open it in this browser within an hour. Check spam if it is not there in a few minutes.`;
    } catch(e){
      out.className = 'gp-note bad';
      out.textContent = (e.code === 'email_address_not_authorized' || /not authorized/i.test(e.message || '')) ? 'Email sign-in is not switched on for this address yet. Please use "Continue with Google" for now.' : e.status === 429 || /rate|seconds/i.test(e.message || '') ? 'Too many sign-in emails just now. Wait a minute, then try again, or continue with Google.' : (isNetwork(e) ? 'You seem to be offline. Try again when you are connected.' : (e.message || 'That did not work. Please try again.'));
    } finally { setTimeout(() => btn.disabled = false, 3000); }
  }
  async function signOut(){
    const waiting = S.pending();
    if(waiting && !(await confirmBox('Unsynced changes', `${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not reached your account yet. If you sign out now ${waiting === 1 ? 'it' : 'they'} will be lost from this browser.`, 'Sign out anyway', 'Stay signed in'))) return;
    try { await loadSdk(); await sb.auth.signOut({scope:'local'}); } catch(e){}
    user = null; S.leave(true); location.reload();
  }

  function signInDialog(message){
    if($('.gp-dialog.signin')) return;
    const d = dialog('Sign in to Ghost Planner', body => {
      body.append(
        message ? h('p', {class:'gp-note bad', role:'alert', text:message}) : '',
        h('p', {class:'gp-lede', text:'Keep your haunted places, plans, road trips and notes in one account, on every phone and computer.'}),
        h('button', {class:'gp-google', type:'button', onclick:e => signInGoogle(e.currentTarget)},
          googleMark(), h('span', {text:'Continue with Google'})),
        h('div', {class:'gp-or'}, h('span', {text:'or get a sign-in link by email'})));
      const out = h('p', {class:'gp-note', role:'status', 'aria-live':'polite'});
      const input = h('input', {type:'email', required:true, autocomplete:'email', placeholder:'you@example.com', 'aria-label':'Email address'});
      const btn = h('button', {class:'gp-btn ghost', type:'submit'}, 'Email me a link');
      body.append(h('form', {class:'gp-email', onsubmit:e => { e.preventDefault(); if(input.checkValidity()) signInEmail(input.value.trim(), out, btn); else input.reportValidity(); }}, input, btn), out,
        h('p', {class:'gp-fine'}, `One account works on ${T.brand} and ${T.other}, but you sign in on each site separately. Without an account, everything stays in this browser as before. `, h('a', {href:ROOT + 'privacy/', text:'Privacy'})));
    });
    d.classList.add('signin');
  }
  function googleMark(){
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48'); svg.setAttribute('width', '22'); svg.setAttribute('height', '22'); svg.setAttribute('aria-hidden', 'true');
    [['#EA4335', 'M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z'], ['#4285F4', 'M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z'], ['#FBBC05', 'M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z'], ['#34A853', 'M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.2-8.5 2.2-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z']]
      .forEach(([f, d]) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('fill', f); p.setAttribute('d', d); svg.append(p); });
    return svg;
  }

  // ── sync ──
  let syncing = false, again = false, status = 'idle', retryTimer = null;
  function setStatus(s){ status = s; renderPill(); }
  async function pull(){
    if(!sb || !user) return;
    setStatus('syncing');
    const uid = user.id, signal = timeout(20000);
    const [p, j, t] = await Promise.all([
      sb.from('gp_places').select('venue_id,favourite,visited,planned_for,notes,updated_at').eq('user_id', uid).eq('site', SITE).abortSignal(signal),
      sb.from('gp_journals').select('notes,updated_at').eq('user_id', uid).eq('site', SITE).abortSignal(signal).maybeSingle(),
      sb.from('gp_trips').select('id,title,venue_ids,planned_for,notes,updated_at').eq('user_id', uid).eq('site', SITE).order('updated_at', {ascending:false}).abortSignal(signal)
    ]).catch(e => [{error:e}, {error:e}, {error:e}]);
    if(p.error || j.error || t.error || !S.cache || S.uid !== uid){ setStatus(S.pending() ? 'offline' : 'error'); scheduleRetry(); return; }
    const c = S.cache, d = c.dirty, server = new Set();
    for(const r of p.data){
      const id = r.venue_id; server.add(id);
      if(d.places[id]) continue; // our change waits to be sent; the send checks for conflicts
      c.places[id] = {favourite:r.favourite, visited:r.visited, planned_for:r.planned_for, notes:r.notes || '', updated_at:r.updated_at};
      delete c.gone[id];
      if((r.favourite || r.visited) && !c.order.includes(id)) c.order.push(id);
    }
    for(const id of Object.keys(c.places).map(Number)) if(!server.has(id) && !d.places[id] && c.places[id].updated_at) delete c.places[id]; // removed on another device
    if(!d.journal) c.journal = j.data ? {notes:j.data.notes || '', updated_at:j.data.updated_at} : {notes:c.journal.updated_at ? '' : c.journal.notes, updated_at:null};
    const tripIds = new Set();
    for(const r of t.data){
      tripIds.add(r.id);
      if(d.trips[r.id] || d.delTrips[r.id]) continue;
      c.trips[r.id] = {id:r.id, title:r.title, venue_ids:r.venue_ids, planned_for:r.planned_for, notes:r.notes || '', updated_at:r.updated_at};
    }
    for(const id of Object.keys(c.trips)) if(!tripIds.has(id) && !d.trips[id] && c.trips[id].updated_at){ delete c.trips[id]; if(c.activeTrip === id) c.activeTrip = null; }
    if(!c.activeTrip && t.data.length) c.activeTrip = t.data[0].id; // carry on with the latest road trip
    c.pulledAt = new Date().toISOString();
    S.saveNow(); reloadApp(); renderAll();
    await flush();
  }

  function scheduleRetry(){ clearTimeout(retryTimer); retryTimer = setTimeout(() => flush(), 30000); }
  async function flush(){
    if(!sb || !user || !S.cache) return;
    if(syncing){ again = true; return; }
    syncing = true; again = false;
    const c = S.cache, uid = user.id;
    if(S.pending()) setStatus('syncing');
    let failed = false;
    try {
      for(const id of Object.keys(c.dirty.places).map(Number)){ if(S.uid !== uid) break; const r = await sendPlace(id); if(r === 'net'){ failed = true; break; } }
      if(!failed && c.dirty.journal && S.uid === uid){ const r = await sendJournal(); if(r === 'net') failed = true; }
      if(!failed) for(const id of Object.keys(c.dirty.delTrips)){ const r = await sendTripDelete(id); if(r === 'net'){ failed = true; break; } }
      if(!failed) for(const id of Object.keys(c.dirty.trips)){ const r = await sendTrip(id); if(r === 'net'){ failed = true; break; } }
    } catch(e){ console.error(e); failed = true; }
    syncing = false;
    if(S.uid === uid) S.saveNow();
    if(failed){ setStatus('offline'); scheduleRetry(); }
    else setStatus(c.conflicts.length ? 'conflict' : 'saved');
    renderAll();
    if(again) flush();
  }
  const placeRow = p => ({favourite:!!p.favourite, visited:!!p.visited, planned_for:p.planned_for || null, notes:p.notes || ''});
  const samePlace = (a, b) => JSON.stringify(placeRow(a)) === JSON.stringify(placeRow(b));
  async function sendPlace(id){
    const c = S.cache, local = c.places[id], sig = timeout();
    const q = () => sb.from('gp_places').select('favourite,visited,planned_for,notes,updated_at').eq('user_id', user.id).eq('site', SITE).eq('venue_id', id).abortSignal(timeout()).maybeSingle();
    if(!local){ // removed here
      const known = c.gone[id];
      let del = sb.from('gp_places').delete().eq('user_id', user.id).eq('site', SITE).eq('venue_id', id);
      if(known) del = del.eq('updated_at', known);
      const {data, error} = await del.select('venue_id').abortSignal(sig);
      if(error) return isNetwork(error) ? 'net' : fail('place', id, error);
      if(!data.length && known){
        const cur = await q();
        if(cur.error) return 'net';
        if(cur.data) return conflict({kind:'place', key:id, mine:null, theirs:cur.data});
      }
      delete c.dirty.places[id]; delete c.gone[id]; return 'ok';
    }
    if(!local.updated_at){
      const {data, error} = await sb.from('gp_places').insert({site:SITE, venue_id:id, ...placeRow(local)}).select('updated_at').abortSignal(sig);
      if(error && error.code === '23505'){ const cur = await q(); if(cur.error) return 'net'; return samePlace(cur.data, local) ? adopt('place', id, cur.data) : conflict({kind:'place', key:id, mine:{...local}, theirs:cur.data}); }
      if(error) return isNetwork(error) ? 'net' : fail('place', id, error);
      local.updated_at = data[0].updated_at; delete c.dirty.places[id]; return 'ok';
    }
    const {data, error} = await sb.from('gp_places').update(placeRow(local)).eq('user_id', user.id).eq('site', SITE).eq('venue_id', id).eq('updated_at', local.updated_at).select('updated_at').abortSignal(sig);
    if(error) return isNetwork(error) ? 'net' : fail('place', id, error);
    if(data.length === 1){ local.updated_at = data[0].updated_at; delete c.dirty.places[id]; return 'ok'; }
    const cur = await q(); if(cur.error) return 'net';
    if(!cur.data){ local.updated_at = null; return sendPlace(id); } // removed elsewhere, ours is newer
    return samePlace(cur.data, local) ? adopt('place', id, cur.data) : conflict({kind:'place', key:id, mine:{...local}, theirs:cur.data});
  }
  async function sendJournal(){
    const c = S.cache, local = c.journal, sig = timeout();
    const q = () => sb.from('gp_journals').select('notes,updated_at').eq('user_id', user.id).eq('site', SITE).abortSignal(timeout()).maybeSingle();
    if(!local.updated_at){
      const {data, error} = await sb.from('gp_journals').insert({site:SITE, notes:local.notes}).select('updated_at').abortSignal(sig);
      if(error && error.code === '23505'){ const cur = await q(); if(cur.error) return 'net'; return cur.data.notes === local.notes ? adopt('journal', 0, cur.data) : conflict({kind:'journal', key:0, mine:{...local}, theirs:cur.data}); }
      if(error) return isNetwork(error) ? 'net' : fail('journal', 0, error);
      local.updated_at = data[0].updated_at; c.dirty.journal = false; return 'ok';
    }
    const {data, error} = await sb.from('gp_journals').update({notes:local.notes}).eq('user_id', user.id).eq('site', SITE).eq('updated_at', local.updated_at).select('updated_at').abortSignal(sig);
    if(error) return isNetwork(error) ? 'net' : fail('journal', 0, error);
    if(data.length === 1){ local.updated_at = data[0].updated_at; c.dirty.journal = false; return 'ok'; }
    const cur = await q(); if(cur.error) return 'net';
    if(!cur.data){ local.updated_at = null; return sendJournal(); }
    return cur.data.notes === local.notes ? adopt('journal', 0, cur.data) : conflict({kind:'journal', key:0, mine:{...local}, theirs:cur.data});
  }
  const tripRow = t => ({title:String(t.title || 'My road trip').trim().slice(0, 120) || 'My road trip', venue_ids:t.venue_ids, planned_for:t.planned_for || null, notes:t.notes || ''});
  const sameTrip = (a, b) => JSON.stringify(tripRow(a)) === JSON.stringify(tripRow(b));
  async function sendTrip(id){
    const c = S.cache, local = c.trips[id], sig = timeout();
    if(!local){ delete c.dirty.trips[id]; return 'ok'; }
    if(!local.venue_ids.length){ delete c.dirty.trips[id]; return 'ok'; }
    const q = () => sb.from('gp_trips').select('id,title,venue_ids,planned_for,notes,updated_at').eq('id', id).abortSignal(timeout()).maybeSingle();
    if(!local.updated_at){
      const {data, error} = await sb.from('gp_trips').insert({id, site:SITE, ...tripRow(local)}).select('updated_at').abortSignal(sig);
      if(error && error.code === '23505'){ const cur = await q(); if(cur.error) return 'net'; if(cur.data){ local.updated_at = cur.data.updated_at; return sendTrip(id); } }
      if(error) return isNetwork(error) ? 'net' : fail('trip', id, error);
      local.updated_at = data[0].updated_at; delete c.dirty.trips[id]; return 'ok';
    }
    const {data, error} = await sb.from('gp_trips').update(tripRow(local)).eq('id', id).eq('updated_at', local.updated_at).select('updated_at').abortSignal(sig);
    if(error) return isNetwork(error) ? 'net' : fail('trip', id, error);
    if(data.length === 1){ local.updated_at = data[0].updated_at; delete c.dirty.trips[id]; return 'ok'; }
    const cur = await q(); if(cur.error) return 'net';
    if(!cur.data){ local.updated_at = null; return sendTrip(id); }
    return sameTrip(cur.data, local) ? adopt('trip', id, cur.data) : conflict({kind:'trip', key:id, mine:{...local}, theirs:cur.data});
  }
  async function sendTripDelete(id){
    const c = S.cache, known = c.dirty.delTrips[id];
    let del = sb.from('gp_trips').delete().eq('id', id);
    if(typeof known === 'string') del = del.eq('updated_at', known);
    const {data, error} = await del.select('id').abortSignal(timeout());
    if(error) return isNetwork(error) ? 'net' : fail('trip', id, error);
    if(!data.length && typeof known === 'string'){
      const cur = await sb.from('gp_trips').select('id,title,venue_ids,planned_for,notes,updated_at').eq('id', id).abortSignal(timeout()).maybeSingle();
      if(cur.error) return 'net';
      if(cur.data){ delete c.dirty.delTrips[id]; return conflict({kind:'tripDeleted', key:id, mine:null, theirs:cur.data}); }
    }
    delete c.dirty.delTrips[id]; return 'ok';
  }
  function adopt(kind, key, theirs){
    const c = S.cache;
    if(kind === 'place'){ c.places[key].updated_at = theirs.updated_at; delete c.dirty.places[key]; }
    if(kind === 'journal'){ c.journal.updated_at = theirs.updated_at; c.dirty.journal = false; }
    if(kind === 'trip'){ c.trips[key].updated_at = theirs.updated_at; delete c.dirty.trips[key]; }
    return 'ok';
  }
  function fail(kind, key, error){
    // The database refused this change (for example a place that is no longer listed). Keep it out of the queue and say so.
    console.warn('Ghost Planner sync refused', kind, key, error);
    const c = S.cache;
    if(kind === 'place') delete c.dirty.places[key];
    if(kind === 'journal') c.dirty.journal = false;
    if(kind === 'trip'){ delete c.dirty.trips[key]; delete c.dirty.delTrips[key]; }
    toast('One change could not be saved', /limit|too many/i.test(error.message || '') ? error.message : 'It was kept in this browser only.');
    return 'ok';
  }
  function conflict(x){
    const c = S.cache;
    // keep both versions until the person decides; ours stays visible, the queue entry waits
    if(x.kind === 'place') delete c.dirty.places[x.key];
    if(x.kind === 'journal') c.dirty.journal = false;
    if(x.kind === 'trip') delete c.dirty.trips[x.key];
    c.conflicts = c.conflicts.filter(o => !(o.kind === x.kind && String(o.key) === String(x.key)));
    c.conflicts.push(x);
    return 'ok';
  }
  function resolve(x, choice){
    const c = S.cache, k = x.key;
    c.conflicts = c.conflicts.filter(o => o !== x);
    const both = (a, b) => [a, b].map(s => (s || '').trim()).filter((s, i, all) => s && all.indexOf(s) === i).join('\n\n— from another device —\n');
    if(x.kind === 'place'){
      const t = x.theirs;
      if(choice === 'theirs'){ c.places[k] = {...placeRow(t), updated_at:t.updated_at}; }
      else if(!x.mine){ c.gone[k] = t.updated_at; delete c.places[k]; c.dirty.places[k] = true; }
      else { const m = choice === 'both' ? {favourite:x.mine.favourite || t.favourite, visited:x.mine.visited || t.visited, planned_for:x.mine.planned_for || t.planned_for, notes:both(x.mine.notes, t.notes)} : placeRow(x.mine);
        c.places[k] = {...m, updated_at:t.updated_at}; c.dirty.places[k] = true; }
    }
    if(x.kind === 'journal'){
      const notes = choice === 'theirs' ? x.theirs.notes : choice === 'both' ? both(x.mine.notes, x.theirs.notes) : x.mine.notes;
      c.journal = {notes, updated_at:x.theirs.updated_at}; c.dirty.journal = choice !== 'theirs';
    }
    if(x.kind === 'trip'){
      if(choice === 'theirs') c.trips[k] = {...x.theirs};
      else if(choice === 'mine'){ c.trips[k] = {...x.mine, updated_at:x.theirs.updated_at}; c.dirty.trips[k] = true; }
      else { c.trips[k] = {...x.theirs}; const id = crypto.randomUUID(); c.trips[id] = {...x.mine, id, title:(x.mine.title + ' (this device)').slice(0, 120), updated_at:null}; c.dirty.trips[id] = true; }
    }
    if(x.kind === 'tripDeleted'){
      if(choice === 'theirs') c.trips[k] = {...x.theirs};
      else { c.dirty.delTrips[k] = x.theirs.updated_at; }
    }
    S.saveNow(); reloadApp(); renderAll(); flush();
  }
  function conflictDialog(){
    const list = (S.cache && S.cache.conflicts) || [];
    if(!list.length) return;
    const x = list[0];
    const label = x.kind === 'journal' ? 'your journal notes' : x.kind.startsWith('trip') ? `the road trip "${(x.theirs && x.theirs.title) || 'Untitled'}"` : `your notes on ${(venue(x.key) || {}).name || 'a place'}`;
    dialog('Changed on another device', body => {
      const show = v => !v ? 'Removed' : x.kind === 'journal' ? (v.notes || '(empty)') : x.kind.startsWith('trip') ? `${v.title}: ${v.venue_ids.length} stops${v.planned_for ? ', ' + fmtDate(v.planned_for) : ''}${v.notes ? '\n' + v.notes : ''}` :
        [v.favourite ? 'Want to visit' : '', v.visited ? 'Been here' : '', v.planned_for ? 'Planned for ' + fmtDate(v.planned_for) : '', v.notes || ''].filter(Boolean).join('\n') || '(nothing saved)';
      body.append(h('p', {text:`You changed ${label} here while it also changed somewhere else. Both versions are kept until you choose.`}),
        h('div', {class:'gp-versions'}, h('div', {}, h('b', {text:'This device'}), h('pre', {text:show(x.mine)})), h('div', {}, h('b', {text:'Other device'}), h('pre', {text:show(x.theirs)}))),
        h('div', {class:'gp-row'},
          x.mine && x.kind !== 'tripDeleted' ? h('button', {class:'gp-btn', type:'button', onclick:e => { resolve(x, 'both'); e.target.closest('dialog').close(); }}, x.kind === 'trip' ? 'Keep both trips' : 'Keep both') : '',
          h('button', {class:'gp-btn ghost', type:'button', onclick:e => { resolve(x, 'mine'); e.target.closest('dialog').close(); }}, x.mine ? 'Keep this device' : 'Remove it'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:e => { resolve(x, 'theirs'); e.target.closest('dialog').close(); }}, 'Keep the other version')));
    }, {onclose:() => setTimeout(conflictDialog, 200)});
  }

  S.on(kind => { if(kind === 'local' && user){ clearTimeout(flush._t); flush._t = setTimeout(flush, 900); renderPill(); } });
  addEventListener('online', () => { if(user){ pull(); } });
  addEventListener('offline', () => { if(user) setStatus('offline'); });
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && user && Date.now() - Date.parse(S.cache.pulledAt || 0) > 60000) pull(); });
  addEventListener('pagehide', () => S.saveNow());
  // another tab of this site changed the account: fetch the saved state once that tab has sent it
  addEventListener('storage', e => { if(user && e.key && e.key.startsWith('gp_acct:' + SITE + ':' + user.id)){ clearTimeout(pull._t); pull._t = setTimeout(pull, 1500); } });

  // ── bringing the app's lists up to date after a switch or a sync ──
  function reloadApp(){ const a = APP(); if(a && a.reload) try { a.reload(); } catch(e){ console.error(e); } }

  // ── guest data: offer to bring it into the account ──
  function guestData(){
    const read = k => { try { return JSON.parse(S.guest(k) || '[]') || []; } catch(e){ return []; } };
    const places = [], seen = new Set();
    for(const b of read(S.keys.bucket)){ const id = S.canonical(b && b.id); if(!venue(id) || seen.has(id)) continue; seen.add(id); places.push({id, visited:!!b.visited, note:String(b.note || '')}); }
    const route = [...new Set(read(S.keys.route).map(s => S.canonical(s && s.id)))].filter(id => venue(id));
    const notes = String(S.guest(S.keys.notes) || '');
    return {places, route, notes};
  }
  const fingerprint = g => { const s = JSON.stringify(g); let x = 5381; for(let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };
  const claimKey = 'gp_guest_claim:' + SITE;
  function maybeImport(force){
    if(!user || !S.cache || !APP()) return; // only where the whole catalogue is loaded, so the preview is complete
    const g = guestData();
    if(!g.places.length && !g.route.length && !g.notes.trim()){ if(force) toast('Nothing to import', 'This browser has no saved places, route or notes.'); return; }
    const fp = fingerprint(g); let claim = null;
    try { claim = JSON.parse(localStorage.getItem(claimKey) || 'null'); } catch(e){}
    if(!force && claim && claim.fp === fp) return; // already handled for this exact data, by this or another account
    const claimIt = how => { try { localStorage.setItem(claimKey, JSON.stringify({fp, how, at:new Date().toISOString()})); } catch(e){} };
    dialog('Bring this browser\'s list into your account?', (body, d) => {
      const names = g.places.map(p => (venue(p.id) || {}).name).filter(Boolean);
      body.append(h('p', {text:'This browser already has things saved from before you signed in. Nothing moves unless you choose to import it, and nothing is ever published.'}),
        h('ul', {class:'gp-import-list'},
          h('li', {}, h('b', {text:`${g.places.length} saved ${g.places.length === 1 ? 'place' : 'places'}`}), g.places.length ? ` (${g.places.filter(p => p.visited).length} been there): ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}` : ''),
          h('li', {}, h('b', {text:g.route.length ? `A ${g.route.length}-stop route` : 'No route'}), g.route.length ? ', saved as a new road trip' : ''),
          h('li', {}, h('b', {text:g.notes.trim() ? 'Journal notes' : 'No journal notes'}), g.notes.trim() ? `, ${g.notes.trim().length} characters, added below any notes already in your account` : '')),
        h('p', {class:'gp-fine', text:'Duplicates are merged. Where both have a note, both notes are kept. Your copy in this browser stays as it is.'}),
        h('div', {class:'gp-row'},
          h('button', {class:'gp-btn', type:'button', onclick:() => { importGuest(g); claimIt('imported'); d.close(); }}, 'Import into my account'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:() => download(`ghost-planner-${SITE}-browser-backup.json`, {site:SITE, exported:new Date().toISOString(), ...g})}, 'Download a backup'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:() => d.close()}, 'Not now'),
          h('button', {class:'gp-link', type:'button', onclick:() => { claimIt('declined'); d.close(); }}, 'Don\'t ask again in this browser')));
    });
  }
  function importGuest(g){
    const c = S.cache;
    const join = (a, b) => [a, b].map(s => (s || '').trim()).filter((s, i, all) => s && all.indexOf(s) === i).join(' / ');
    for(const p of g.places){
      const cur = c.places[p.id] || {favourite:false, visited:false, planned_for:null, notes:'', updated_at:null};
      const next = {...cur, visited:cur.visited || p.visited, favourite:(cur.favourite || !p.visited) && !(cur.visited || p.visited), notes:join(cur.notes, p.note).slice(0, 20000)};
      if(!samePlace(cur, next) || !c.places[p.id]){ c.places[p.id] = next; c.dirty.places[p.id] = true; }
      if(!c.order.includes(p.id)) c.order.push(p.id);
    }
    if(g.notes.trim() && !c.journal.notes.includes(g.notes.trim())){
      c.journal.notes = (c.journal.notes.trim() ? c.journal.notes.trimEnd() + `\n\n— Imported from this browser, ${fmtDate(new Date().toISOString().slice(0, 10))} —\n` : '') + g.notes.trim();
      c.dirty.journal = true;
    }
    if(g.route.length){
      const id = crypto.randomUUID();
      c.trips[id] = {id, title:'Imported road trip', venue_ids:g.route.slice(0, 100), planned_for:null, notes:'', updated_at:null};
      c.dirty.trips[id] = true;
      if(!c.activeTrip) c.activeTrip = id;
    }
    S.saveNow(); reloadApp(); renderAll(); flush();
    toast('Imported', 'Your list is now in your account.');
  }

  // ── header button and sync pill ──
  function renderAccountButtons(){
    for(const slot of $$('.gp-acct-slot')){
      slot.replaceChildren();
      if(user || S.signedIn){
        const info = (S.cache && S.cache.user) || {};
        const btn = h('button', {class:'gp-acct-btn in', type:'button', 'aria-haspopup':'menu', 'aria-expanded':'false', title:'Your Ghost Planner account'},
          info.avatar ? h('img', {src:info.avatar, alt:'', referrerpolicy:'no-referrer', width:28, height:28}) : h('span', {class:'gp-initial', text:(info.name || 'G')[0].toUpperCase()}),
          h('span', {class:'gp-acct-label', text:'My ghost hunts'}));
        const menu = h('div', {class:'gp-menu', role:'menu', hidden:true},
          h('a', {role:'menuitem', href:T.journal, onclick:() => { const a = APP(); if(a && a.openJournal){ a.openJournal(); menu.hidden = true; } }}, 'My dashboard'),
          h('button', {role:'menuitem', type:'button', onclick:() => { menu.hidden = true; myReviewsDialog(); }}, 'My reviews'),
          h('button', {role:'menuitem', type:'button', onclick:() => { menu.hidden = true; signOut(); }}, 'Sign out'));
        btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
        document.addEventListener('click', () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); });
        slot.append(btn, menu);
      } else {
        slot.append(h('button', {class:'gp-acct-btn', type:'button', onclick:() => signInDialog()}, h('span', {class:'gp-acct-label', text:'Sign in'})));
      }
    }
  }
  function renderPill(){
    if(!user && !S.signedIn){ $('#gpPill') && $('#gpPill').remove(); return; }
    let p = $('#gpPill');
    if(!p){ p = h('button', {id:'gpPill', class:'gp-pill', type:'button', onclick:() => { if(S.cache && S.cache.conflicts.length) conflictDialog(); else if(!navigator.onLine || status === 'offline') toast('Waiting to sync', 'Changes are saved in this browser and will be sent when you are back online.'); else flush(); }}); document.body.append(p); }
    const n = S.pending(), k = S.cache ? S.cache.conflicts.length : 0;
    let text = '', cls = '';
    if(k){ text = `${k} ${k === 1 ? 'change needs' : 'changes need'} your choice`; cls = 'warn'; }
    else if(n && (status === 'offline' || !navigator.onLine)){ text = `Offline: ${n} ${n === 1 ? 'change' : 'changes'} waiting`; cls = 'warn'; }
    else if(n || status === 'syncing'){ text = 'Saving to your account…'; }
    else if(status === 'saved'){ text = 'Saved to your account'; cls = 'ok'; clearTimeout(p._t); p._t = setTimeout(() => { if(status === 'saved'){ p.hidden = true; } }, 2500); }
    else if(status === 'error'){ text = 'Could not reach your account. Retrying'; cls = 'warn'; }
    p.hidden = !text; p.className = 'gp-pill ' + cls; p.textContent = text;
    if(k && !$('.gp-dialog')) conflictDialog();
  }

  // ── dashboard ──
  async function myReviews(){
    if(!user) return [];
    await loadSdk();
    const {data, error} = await sb.from('gp_reviews').select(REVIEW_COLS).eq('user_id', user.id).order('updated_at', {ascending:false}).abortSignal(timeout());
    if(error) throw error;
    return data;
  }
  let reviewsCache = null;
  async function refreshReviews(){ try { reviewsCache = await myReviews(); } catch(e){ reviewsCache = reviewsCache || null; } return reviewsCache; }

  function renderDashboard(){
    const root = $('#gpDashboard');
    if(!root) return;
    root.replaceChildren();
    if(!S.signedIn){
      root.append(h('section', {class:'gp-dash guest'},
        h('div', {class:'gp-dash-ghost', 'aria-hidden':'true'}),
        h('div', {}, h('p', {class:'gp-kicker', text:'Your ghost hunter dashboard'}), h('h2', {text:'Keep every haunt, plan and road trip in one place'}),
          h('p', {text:'Sign in to see your saved places, planned investigations and road trips on any phone or computer, and to leave ghost reviews. Your list below still works without an account, saved in this browser.'}),
          h('div', {class:'gp-row'}, h('button', {class:'gp-google small', type:'button', onclick:e => signInGoogle(e.currentTarget)}, googleMark(), h('span', {text:'Continue with Google'})),
            h('button', {class:'gp-btn ghost', type:'button', onclick:() => signInDialog()}, 'Use email instead')))));
      return;
    }
    const c = S.cache, info = c.user || {};
    const places = Object.entries(c.places).map(([id, p]) => ({id:+id, ...p, l:venue(+id)})).filter(p => p.l);
    const want = places.filter(p => p.favourite && !p.visited), been = places.filter(p => p.visited);
    const today = new Date().toISOString().slice(0, 10);
    const trips = Object.values(c.trips).filter(t => t.venue_ids.length).sort((a, b) => (b.updated_at || '9') > (a.updated_at || '9') ? 1 : -1);
    const upcoming = [...places.filter(p => p.planned_for && p.planned_for >= today).map(p => ({date:p.planned_for, kind:'place', p})),
      ...trips.filter(t => t.planned_for && t.planned_for >= today).map(t => ({date:t.planned_for, kind:'trip', t}))].sort((a, b) => a.date < b.date ? -1 : 1);
    const reviews = (reviewsCache || []).filter(r => r.site === SITE);
    const regions = new Set(been.map(p => p.l.region));
    const rank = been.length >= 25 ? 'Master of the uncanny' : been.length >= 10 ? 'Seasoned investigator' : been.length >= 3 ? 'Night watcher' : 'New recruit';

    const hero = h('div', {class:'gp-dash-hero'},
      info.avatar ? h('img', {class:'gp-avatar', src:info.avatar, alt:'', referrerpolicy:'no-referrer'}) : h('span', {class:'gp-avatar gp-initial big', text:(info.name || 'G')[0].toUpperCase()}),
      h('div', {class:'gp-hero-text'}, h('p', {class:'gp-kicker', text:rank}), h('h2', {text:`${greeting()}, ${(info.name || 'ghost hunter').split(' ')[0]}`}),
        h('p', {class:'gp-sync', text:syncLine()})),
      h('div', {class:'gp-hero-actions'}, h('button', {class:'gp-btn ghost small', type:'button', onclick:() => maybeImport(true)}, 'Import from this browser'), h('button', {class:'gp-btn ghost small', type:'button', onclick:signOut}, 'Sign out')));
    const stat = (n, label, target) => h('a', {class:'gp-stat', href:'#' + target, onclick:e => { e.preventDefault(); const t = document.getElementById(target); t && t.scrollIntoView({behavior:'smooth', block:'start'}); }}, h('b', {text:String(n)}), h('span', {text:label}));
    const stats = h('div', {class:'gp-stats'}, stat(want.length, 'Want to visit', 'gpWant'), stat(been.length, 'Been here', 'gpBeen'), stat(upcoming.length, 'Planned visits', 'gpPlans'), stat(trips.length, 'Road trips', 'gpTrips'), stat(reviews.length, 'Ghost reviews', 'gpReviews'), stat(regions.size, SITE === 'uk' ? 'Regions explored' : 'States explored', 'gpBeen'));

    const placeChip = (p, extra) => h('li', {class:'gp-chip-row'},
      h('a', {href:placeUrl(p.l), class:'gp-chip-name', onclick:e => { const a = APP(); if(a && a.openLocation){ e.preventDefault(); a.openLocation(p.id); } }}, p.l.name),
      h('span', {class:'gp-chip-meta', text:`${p.l.city}${extra ? ' · ' + extra : ''}`}));
    const section = (id, title, sub, content, empty) => h('section', {class:'gp-card', id}, h('h3', {text:title}), sub ? h('p', {class:'gp-fine', text:sub}) : '', content || h('p', {class:'gp-empty', text:empty}));

    const plans = upcoming.length ? h('ol', {class:'gp-timeline'}, upcoming.slice(0, 12).map(u => h('li', {},
      h('time', {datetime:u.date}, h('b', {text:new Date(u.date + 'T12:00').getDate()}), h('span', {text:new Date(u.date + 'T12:00').toLocaleDateString(SITE === 'uk' ? 'en-GB' : 'en-US', {month:'short'})})),
      u.kind === 'place' ? h('div', {}, h('a', {href:placeUrl(u.p.l), text:u.p.l.name}), h('span', {class:'gp-fine', text:u.p.l.city})) :
        h('div', {}, h('button', {class:'gp-link', type:'button', onclick:() => openTrip(u.t.id), text:u.t.title}), h('span', {class:'gp-fine', text:`Road trip, ${u.t.venue_ids.length} stops`}))))) : null;

    const tripCards = trips.length ? h('div', {class:'gp-trips'}, trips.map(t => {
      const stops = t.venue_ids.map(venue).filter(Boolean);
      return h('article', {class:'gp-trip' + (c.activeTrip === t.id ? ' active' : '')},
        h('h4', {text:t.title}),
        h('p', {class:'gp-fine', text:`${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}${t.planned_for ? ' · ' + fmtDate(t.planned_for) : ''}${c.activeTrip === t.id ? ' · open in your route' : ''}`}),
        h('p', {class:'gp-trip-stops', text:stops.slice(0, 4).map(l => l.name).join(' → ') + (stops.length > 4 ? ' …' : '')}),
        h('div', {class:'gp-row'},
          h('button', {class:'gp-btn small', type:'button', onclick:() => openTrip(t.id)}, 'Open'),
          h('button', {class:'gp-btn ghost small', type:'button', onclick:() => editTrip(t.id)}, 'Edit'),
          h('button', {class:'gp-btn ghost small', type:'button', onclick:() => shareCard({title:t.title, ids:t.venue_ids})}, 'Share card')));
    })) : null;

    const reviewList = reviews.length ? h('ul', {class:'gp-myreviews'}, reviews.map(r => h('li', {},
      h('span', {class:'gp-badge ' + r.status, text:STATUS[r.status]}), h('a', {href:placeUrl(venue(r.venue_id)), text:(venue(r.venue_id) || {}).name || 'A place'}), stars(r.rating)))) : null;

    const journalNote = h('section', {class:'gp-card', id:'gpNotesCard'}, h('h3', {text:'My notes'}), h('p', {class:'gp-fine', text:'Private. Only you can see these, on any device you sign in on. Edit them in the journal notes box below.'}),
      h('p', {class:'gp-notes-preview', text:(c.journal.notes || '').trim().slice(0, 280) || 'No notes yet.'}));

    root.append(h('section', {class:'gp-dash'}, hero, stats,
      h('div', {class:'gp-grid'},
        section('gpPlans', 'Planned investigations', 'Dates you have set for places and road trips. Open any place and choose "Plan a visit" to add one.', plans, 'Nothing planned yet.'),
        section('gpTrips', 'My road trips', 'Saved to your account. Open one to load it into the route planner.', tripCards, 'Add places to your route and they are saved here as a road trip.'),
        section('gpWant', 'Want to visit', null, want.length ? h('ul', {class:'gp-chips'}, want.slice(0, 40).map(p => placeChip(p, p.planned_for ? 'planned ' + fmtDate(p.planned_for) : ''))) : null, 'Press "+ Add to list" on any place.'),
        section('gpBeen', 'Been here', null, been.length ? h('ul', {class:'gp-chips'}, been.slice(0, 40).map(p => placeChip(p, reviews.some(r => r.venue_id === p.id) ? 'reviewed' : ''))) : null, 'Mark a place as investigated and it appears here.'),
        section('gpReviews', 'My ghost reviews', 'Reviews are checked before anyone else can see them.', reviewList, 'You have not reviewed anywhere yet.'),
        journalNote),
      h('div', {class:'gp-row gp-dash-foot'},
        h('button', {class:'gp-link', type:'button', onclick:exportMine}, 'Download my data'),
        h('button', {class:'gp-link', type:'button', onclick:myReviewsDialog}, 'Manage my reviews'),
        h('a', {class:'gp-link', href:ROOT + 'contact/', text:'Ask us to delete my account'}))));
    if(reviewsCache === null && user){ reviewsCache = []; refreshReviews().then(r => { if(r && r.length) renderDashboard(); }); }
  }
  const greeting = () => { const hr = new Date().getHours(); return hr < 5 ? 'Still awake' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; };
  function syncLine(){
    const n = S.pending(), k = S.cache.conflicts.length;
    if(k) return `${k} ${k === 1 ? 'change needs' : 'changes need'} your choice`;
    if(n) return navigator.onLine ? `Saving ${n} ${n === 1 ? 'change' : 'changes'}…` : `Offline. ${n} ${n === 1 ? 'change is' : 'changes are'} waiting in this browser`;
    return S.cache.pulledAt ? 'Everything is saved to your account' : 'Connecting to your account…';
  }
  function openTrip(id){
    const c = S.cache; if(!c.trips[id]) return;
    c.activeTrip = id; S.saveNow(); reloadApp();
    const a = APP(); if(a && a.openRoute) a.openRoute(); else location.href = ROOT + '#route';
  }
  function editTrip(id){
    const c = S.cache, t = c.trips[id]; if(!t) return;
    dialog('Edit road trip', (body, d) => {
      const title = h('input', {value:t.title, maxlength:120, required:true, 'aria-label':'Trip name'});
      const date = h('input', {type:'date', value:t.planned_for || '', 'aria-label':'Planned date'});
      const notes = h('textarea', {rows:4, maxlength:20000, 'aria-label':'Private notes'}); notes.value = t.notes || '';
      body.append(h('label', {class:'gp-field'}, 'Name', title), h('label', {class:'gp-field'}, 'Planned for (optional)', date), h('label', {class:'gp-field'}, 'Private notes', notes),
        h('p', {class:'gp-fine', text:`${t.venue_ids.length} stops. Open the trip to change the stops in the route planner.`}),
        h('div', {class:'gp-row'},
          h('button', {class:'gp-btn', type:'button', onclick:() => { if(!title.value.trim()) return title.reportValidity(); Object.assign(t, {title:title.value.trim().slice(0, 120), planned_for:date.value || null, notes:notes.value}); c.dirty.trips[id] = true; S.saveNow(); d.close(); renderAll(); flush(); }}, 'Save'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:async () => { if(!(await confirmBox('Delete this road trip?', `"${t.title}" will be removed from your account on every device.`, 'Delete trip'))) return;
            c.dirty.delTrips[id] = t.updated_at || true; delete c.dirty.trips[id]; delete c.trips[id]; if(c.activeTrip === id) c.activeTrip = null; S.saveNow(); d.close(); reloadApp(); renderAll(); flush(); }}, 'Delete trip')));
    });
  }
  async function exportMine(){
    let reviews = [];
    try { reviews = await myReviews(); } catch(e){}
    const c = S.cache;
    download(`ghost-planner-${SITE}-my-data.json`, {site:SITE, exported:new Date().toISOString(), account:{email:(c.user || {}).email},
      places:Object.entries(c.places).map(([id, p]) => ({venue_id:+id, name:(venue(+id) || {}).name, ...placeRow(p)})), journal:c.journal.notes,
      trips:Object.values(c.trips).map(t => ({title:t.title, stops:t.venue_ids.map(id => (venue(id) || {}).name || id), planned_for:t.planned_for, notes:t.notes})),
      reviews:reviews.map(r => ({site:r.site, venue_id:r.venue_id, alias:r.alias, rating:r.rating, experience:r.experience, story:r.story, status:r.status, updated_at:r.updated_at}))});
  }

  // ── "Plan a visit" and "Been here" on a place ──
  function mountPlaceTools(el){
    const id = S.canonical(el.dataset.venue); if(!venue(id)) return;
    el.replaceChildren();
    if(!S.signedIn){
      el.append(h('p', {class:'gp-fine'}, h('button', {class:'gp-link', type:'button', onclick:() => signInDialog()}, 'Sign in'), ' to plan a visit and keep private notes on every device.'));
      return;
    }
    const p = S.cache.places[id] || {};
    const date = h('input', {type:'date', value:p.planned_for || '', 'aria-label':'Plan a visit on', min:new Date().toISOString().slice(0, 10)});
    date.onchange = () => { S.setPlan(id, date.value || null); reloadApp(); toast(date.value ? 'Visit planned' : 'Plan removed', date.value ? fmtDate(date.value) : venue(id).name); };
    const notes = h('textarea', {rows:2, maxlength:20000, placeholder:'Private notes, only you can see these', 'aria-label':'My notes'}); notes.value = p.notes || '';
    notes.onchange = () => { S.setPlace(id, {notes:notes.value}); reloadApp(); };
    const tog = (label, key) => { const b = h('button', {type:'button', class:'gp-toggle' + (p[key] ? ' on' : ''), 'aria-pressed':String(!!p[key])}, label);
      b.onclick = () => { const cur = (S.cache.places[id] || {})[key]; const patch = {[key]:!cur}; if(key === 'visited' && !cur) patch.favourite = false; S.setPlace(id, patch); reloadApp(); mountPlaceTools(el); }; return b; };
    el.append(h('div', {class:'gp-private'}, h('p', {class:'gp-private-title', text:'Private to you'}),
      h('div', {class:'gp-row'}, tog('Want to visit', 'favourite'), tog('Been here', 'visited')),
      h('label', {class:'gp-field inline'}, 'Plan a visit', date), h('label', {class:'gp-field'}, 'My notes', notes)));
  }

  // ── visitor experiences ──
  const rest = (path) => fetch(C.url + '/rest/v1/' + path, {headers:{apikey:C.key, Accept:'application/json'}, signal:timeout(12000)}).then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  async function mountExperiences(el){
    const id = S.canonical(el.dataset.venue), l = venue(id) || {id, name:el.dataset.name || 'this place'};
    if(!id) return;
    el.dataset.mounted = '1';
    el.classList.add('gp-exp-wrap');
    el.replaceChildren(h('h2', {class:'gp-exp-title', text:'Visitor experiences'}),
      h('p', {class:'gp-fine', text:'What visitors say happened, in their own words. Self-reported and checked by us before it appears. Separate from our own research above.'}));
    const summary = h('div', {class:'gp-exp-summary', 'aria-live':'polite'}, h('span', {class:'gp-fine', text:'Loading visitor ratings…'}));
    const mine = h('div', {class:'gp-exp-mine'});
    const list = h('ol', {class:'gp-exp-list'});
    const more = h('button', {class:'gp-btn ghost small', type:'button', hidden:true}, 'Show more experiences');
    const cta = h('button', {class:'gp-btn', type:'button', onclick:() => reviewDialog(l, el)}, 'Leave a ghost review');
    el.append(summary, h('div', {class:'gp-row'}, cta), mine, list, more);
    // ratings: every approved visitor rating, nothing else
    rest(`gp_public_reviews?select=rating,experience&site=eq.${SITE}&venue_id=eq.${id}&limit=2000`).then(rows => {
      summary.replaceChildren();
      if(!rows.length){ summary.append(h('p', {class:'gp-exp-empty', text:'No visitor experiences yet. If you have been, yours could be the first, whether or not anything happened.'})); return; }
      const avg = rows.reduce((n, r) => n + r.rating, 0) / rows.length;
      const count = k => rows.filter(r => r.experience === k).length;
      summary.append(h('div', {class:'gp-exp-score'}, h('b', {text:avg.toFixed(1)}), stars(Math.round(avg)), h('span', {text:`from ${rows.length} visitor ${rows.length === 1 ? 'rating' : 'ratings'}`})),
        h('ul', {class:'gp-exp-split', 'aria-label':'What visitors reported'}, ['none', 'unsure', 'unexplained'].map(k => h('li', {}, h('b', {text:String(count(k))}), h('span', {text:EXP[k]})))));
    }).catch(() => { summary.replaceChildren(h('p', {class:'gp-fine', text:'Visitor experiences could not load just now.'})); });
    let offset = 0;
    const page = async () => {
      more.disabled = true;
      try {
        const rows = await rest(`gp_public_reviews?select=id,alias,rating,experience,story,published_at&site=eq.${SITE}&venue_id=eq.${id}&order=published_at.desc&limit=6&offset=${offset}`);
        offset += rows.length;
        rows.slice(0, 5).forEach(r => list.append(reviewItem(r)));
        if(rows.length > 5) offset--; // the sixth only tells us there is more
        more.hidden = rows.length <= 5;
      } catch(e){ more.hidden = false; more.textContent = 'Try loading again'; }
      more.disabled = false;
    };
    more.onclick = page;
    page();
    if(S.signedIn) loadSdk().then(() => refreshReviews()).then(rs => { const r = (rs || []).find(x => x.site === SITE && x.venue_id === id); if(r){ cta.textContent = 'Edit my review'; cta.onclick = () => reviewDialog(l, el, r); mine.replaceChildren(ownReview(r, l, el)); $$('.gp-report', list).forEach(b => { if(b.dataset.id === r.id) b.remove(); }); } }).catch(() => {});
  }
  function reviewItem(r){
    const li = h('li', {class:'gp-exp-item'},
      h('div', {class:'gp-exp-head'}, stars(r.rating), h('span', {class:'gp-exp-kind ' + r.experience, text:EXP[r.experience] || ''})),
      h('p', {class:'gp-exp-story', text:r.story}),
      h('p', {class:'gp-exp-by'}, h('span', {text:`${r.alias || 'Anonymous'}, ${monthYear(r.published_at)}`}),
        h('button', {class:'gp-link gp-report', type:'button', 'data-id':r.id, onclick:() => reportDialog(r)}, 'Report')));
    return li;
  }
  function ownReview(r, l, el){
    return h('div', {class:'gp-own'}, h('p', {}, h('b', {text:'Your review: '}), h('span', {class:'gp-badge ' + r.status, text:STATUS[r.status]})),
      h('p', {class:'gp-fine', text:r.status === 'pending' ? 'We check every review before it appears. You can still edit or delete it.' : r.status === 'rejected' ? 'This was not published. You can edit it and send it again, or delete it.' : 'Published. Editing it takes it down until it is checked again.'}),
      h('div', {class:'gp-row'}, h('button', {class:'gp-btn ghost small', type:'button', onclick:() => reviewDialog(l, el, r)}, 'Edit'), h('button', {class:'gp-btn ghost small', type:'button', onclick:() => deleteReview(r, el)}, 'Delete')));
  }

  function reviewDialog(l, el, existing){
    if(!S.signedIn){ signInDialog(); return; }
    let sending = false;
    dialog(existing ? 'Edit your ghost review' : 'What happened when you visited?', (body, d) => {
      const form = h('form', {class:'gp-review-form', novalidate:true});
      const visited = h('input', {type:'checkbox', required:true, checked:!!existing});
      const starSet = h('fieldset', {class:'gp-starpick'}, h('legend', {text:'How would you rate the visit?'}),
        [5, 4, 3, 2, 1].map(n => h('span', {}, h('input', {type:'radio', name:'rating', id:'gpStar' + n, value:n, required:true, checked:existing && existing.rating === n}), h('label', {for:'gpStar' + n, title:`${n} ${n === 1 ? 'star' : 'stars'}`}, h('span', {class:'gp-sr', text:`${n} ${n === 1 ? 'star' : 'stars'}`}), '★'))));
      const expSet = h('fieldset', {class:'gp-exp-pick'}, h('legend', {text:'Did anything happen?'}),
        ['none', 'unsure', 'unexplained'].map(k => h('label', {class:'gp-exp-opt'}, h('input', {type:'radio', name:'experience', value:k, required:true, checked:existing && existing.experience === k}), h('span', {text:EXP[k]}))));
      const story = h('textarea', {name:'story', rows:7, minlength:10, maxlength:3000, required:true, placeholder:'What was it like? What did you see, hear or feel, if anything? Quiet visits are just as useful.'});
      story.value = existing ? existing.story : '';
      const count = h('span', {class:'gp-fine', 'aria-live':'polite'});
      const alias = h('input', {name:'alias', maxlength:40, value:existing ? existing.alias : 'Anonymous', required:true, autocomplete:'off'});
      const out = h('p', {class:'gp-note', role:'status', 'aria-live':'polite'});
      const preview = h('div', {class:'gp-preview', 'aria-label':'Public preview'});
      const submit = h('button', {class:'gp-btn', type:'submit'}, existing ? 'Send edited review' : 'Send for checking');
      const val = () => ({rating:+((form.querySelector('[name=rating]:checked') || {}).value || 0), experience:(form.querySelector('[name=experience]:checked') || {}).value || '', story:story.value.trim(), alias:alias.value.trim() || 'Anonymous'});
      const update = () => {
        const v = val(); if(out.classList.contains('bad')){ out.textContent = ''; out.className = 'gp-note'; } count.textContent = `${v.story.length} / 3,000 characters${v.story.length && v.story.length < 10 ? ', at least 10' : ''}`;
        preview.replaceChildren(h('p', {class:'gp-kicker', text:'How it will look to everyone'}), h('ol', {class:'gp-exp-list'}, reviewItem({id:'', alias:v.alias, rating:v.rating || 0, experience:v.experience, story:v.story || 'Your story appears here.', published_at:new Date().toISOString()})));
        $$('.gp-report', preview).forEach(b => b.remove());
      };
      form.addEventListener('input', update);
      form.append(h('p', {class:'gp-lede'}, h('b', {text:l.name}), l.city ? `, ${l.city}` : ''),
        h('label', {class:'gp-check'}, visited, h('span', {text:'I visited this place myself'})),
        starSet, expSet,
        h('label', {class:'gp-field'}, 'Your story', story, count),
        h('label', {class:'gp-field'}, 'Name to show (your email and account are never shown)', alias),
        h('div', {class:'gp-warn'}, h('b', {text:'Before you send: '}), 'leave out your own or anyone else\'s private details, addresses, car registrations and exact dates. Only visit places you are allowed in. Never trespass or go onto private homes.'),
        preview, out, h('div', {class:'gp-row'}, submit, h('button', {class:'gp-btn ghost', type:'button', onclick:() => d.close()}, 'Cancel')),
        h('p', {class:'gp-fine', text:'Your review stays private until we have checked it. Your private notes and plans are never part of a review.'}));
      form.onsubmit = async e => {
        e.preventDefault();
        if(sending) return;
        const v = val();
        if(!visited.checked){ out.className = 'gp-note bad'; out.textContent = 'Please confirm you visited this place yourself.'; return; }
        if(!v.rating){ out.className = 'gp-note bad'; out.textContent = 'Choose a star rating for the visit.'; return; }
        if(!v.experience){ out.className = 'gp-note bad'; out.textContent = 'Say whether anything happened. "Nothing unusual" is a perfectly good answer.'; return; }
        if(v.story.length < 10 || v.story.length > 3000){ out.className = 'gp-note bad'; out.textContent = 'Your story needs between 10 and 3,000 characters.'; return; }
        if(v.alias.length > 40){ out.className = 'gp-note bad'; out.textContent = 'Keep the name to 40 characters.'; return; }
        sending = true; submit.disabled = true; out.className = 'gp-note'; out.textContent = 'Sending…';
        try {
          await loadSdk();
          const row = {alias:v.alias, rating:v.rating, experience:v.experience, story:v.story, visit_confirmed:true};
          let res;
          if(existing) res = await sb.from('gp_reviews').update(row).eq('id', existing.id).eq('updated_at', existing.updated_at).select(REVIEW_COLS).abortSignal(timeout());
          else res = await sb.from('gp_reviews').insert({site:SITE, venue_id:l.id, ...row}).select(REVIEW_COLS).abortSignal(timeout());
          if(res.error){
            if(res.error.code === '23505'){ out.className = 'gp-note bad'; out.textContent = 'You have already reviewed this place. Close this and choose "Edit my review".'; return; }
            if(isNetwork(res.error)){
              // the request may have arrived before the connection dropped: look before saying it failed
              const check = await myReviews().catch(() => null);
              const got = check && check.find(r => r.site === SITE && r.venue_id === l.id && (!existing || r.updated_at !== existing.updated_at));
              if(got){ res = {data:[got]}; }
              else { out.className = 'gp-note bad'; out.textContent = 'The connection dropped and your review did not arrive. Your text is still here, so try again.'; return; }
            } else throw res.error;
          }
          if(existing && !res.data.length){ out.className = 'gp-note bad'; out.textContent = 'This review changed somewhere else in the meantime. Close this, reopen it and make your edit again.'; return; }
          reviewsCache = null; await refreshReviews();
          d.close();
          dialog('Thank you', b => b.append(h('p', {class:'gp-lede', text:existing ? 'Your edited review is waiting to be checked. Until then the earlier version is not shown.' : 'Your review is waiting to be checked. It will appear here once we have read it.'}),
            h('p', {class:'gp-fine', text:'You can see its status, edit it or delete it any time from My reviews.'}), h('button', {class:'gp-btn', type:'button', onclick:e => e.target.closest('dialog').close()}, 'Done')));
          if(el && el.isConnected) mountExperiences(el);
          renderDashboard();
        } catch(err){
          out.className = 'gp-note bad';
          out.textContent = /limit|too many/i.test(err.message || '') ? err.message : 'That did not work. Please check what you wrote and try again.';
          console.warn(err);
        } finally { sending = false; submit.disabled = false; }
      };
      body.append(form); update();
    }, {wide:true});
  }
  async function deleteReview(r, el){
    if(!(await confirmBox('Delete your review?', 'It will be removed from your account and, if it was published, from the site.', 'Delete review'))) return;
    try {
      await loadSdk();
      const {error} = await sb.from('gp_reviews').delete().eq('id', r.id).select('id').abortSignal(timeout());
      if(error) throw error;
      reviewsCache = null; await refreshReviews();
      toast('Review deleted', '');
      if(el && el.isConnected) mountExperiences(el);
      renderDashboard();
      return true;
    } catch(e){ toast('Not deleted', 'Check your connection and try again.'); return false; }
  }
  function reportDialog(r){
    if(!S.signedIn){ signInDialog('Sign in to report a review. It stops the report button being misused.'); return; }
    dialog('Report this review', (body, d) => {
      const reason = h('textarea', {rows:4, minlength:3, maxlength:500, required:true, placeholder:'What is wrong with it? For example: it names a private person, gives a home address, encourages trespassing, or is spam.'});
      const out = h('p', {class:'gp-note', role:'status'});
      const send = h('button', {class:'gp-btn', type:'button'}, 'Send report');
      send.onclick = async () => {
        const text = reason.value.trim();
        if(text.length < 3 || text.length > 500){ out.className = 'gp-note bad'; out.textContent = 'Say what is wrong in 3 to 500 characters.'; return; }
        send.disabled = true;
        try {
          await loadSdk();
          const {error} = await sb.from('gp_reports').insert({review_id:r.id, reason:text}).abortSignal(timeout());
          if(error && error.code === '23505'){ out.className = 'gp-note ok'; out.textContent = 'You have already reported this review. We will look at it.'; return; }
          if(error && error.code === '23503'){ out.className = 'gp-note ok'; out.textContent = 'This review has already been taken down.'; return; }
          if(error) throw error;
          d.close(); toast('Report sent', 'Thank you. We will look at it.');
        } catch(e){ out.className = 'gp-note bad'; out.textContent = /limit|too many/i.test(e.message || '') ? e.message : 'Not sent. Check your connection and try again.'; send.disabled = false; }
      };
      body.append(h('p', {text:'Reports go only to us. The person who wrote it is not told who reported it.'}), h('label', {class:'gp-field'}, 'Reason', reason), out, h('div', {class:'gp-row'}, send, h('button', {class:'gp-btn ghost', type:'button', onclick:() => d.close()}, 'Cancel')));
    });
  }
  async function myReviewsDialog(){
    if(!S.signedIn){ signInDialog(); return; }
    let rows;
    try { rows = await myReviews(); } catch(e){ toast('Could not load your reviews', 'Check your connection and try again.'); return; }
    reviewsCache = rows;
    dialog('My reviews', body => {
      const here = rows.filter(r => r.site === SITE), there = rows.length - here.length;
      if(!here.length) body.append(h('p', {class:'gp-empty', text:'You have not left a ghost review on this site yet. Open any place and press "Leave a ghost review".'}));
      body.append(h('ul', {class:'gp-myreviews big'}, here.map(r => { const l = venue(r.venue_id) || {id:r.venue_id, name:'A place', city:''};
        return h('li', {}, h('div', {}, h('a', {href:placeUrl(l), text:l.name}), stars(r.rating), h('span', {class:'gp-badge ' + r.status, text:STATUS[r.status]})),
          h('p', {class:'gp-exp-story', text:r.story.length > 220 ? r.story.slice(0, 220) + '…' : r.story}),
          h('div', {class:'gp-row'}, h('button', {class:'gp-btn ghost small', type:'button', onclick:e => { e.target.closest('dialog').close(); reviewDialog(l, $(`.gp-exp[data-venue="${r.venue_id}"]`), r); }}, 'Edit'),
            h('button', {class:'gp-btn ghost small', type:'button', onclick:async e => { if(await deleteReview(r, $(`.gp-exp[data-venue="${r.venue_id}"]`))) e.target.closest('li').remove(); }}, 'Delete'))); })),
        there ? h('p', {class:'gp-fine'}, `You also have ${there} ${there === 1 ? 'review' : 'reviews'} on `, h('a', {href:T.otherUrl, text:T.other}), '.') : '');
    }, {wide:true});
  }

  // ── share cards (drawn by gp-cards.js, loaded when first needed) ──
  let cardsLoading = null;
  function loadCards(){ if(window.GP_CARDS) return Promise.resolve(); return cardsLoading || (cardsLoading = new Promise((res, rej) => { const s = h('script', {src:ROOT + 'gp-cards.js'}); s.onload = res; s.onerror = () => { cardsLoading = null; rej(new Error('offline')); }; document.head.append(s); })); }
  function shareCard({title, ids}){
    const stops = [...new Set(ids.map(S.canonical))].map(venue).filter(Boolean).slice(0, 100);
    if(!stops.length) return toast('Nothing to share', 'Add some places first.');
    dialog('Share your road trip', (body, d) => {
      const name = h('input', {maxlength:60, value:(title && title !== 'My road trip' ? title : '').slice(0, 60), placeholder:'Optional title, for example "York After Dark"'});
      const canvasWrap = h('div', {class:'gp-card-preview'}, h('p', {class:'gp-fine', text:'Drawing your card…'}));
      const linkFor = () => { const u = new URL(ROOT + (SITE === 'uk' ? 'route-planner/' : 'road-trip-planner/'), location.origin); u.searchParams.set('stops', stops.slice(0, 10).map(l => l.id).join('-')); const t = name.value.trim(); if(t) u.searchParams.set('t', t); return u.href; };
      let canvas = null;
      const draw = () => loadCards().then(() => { canvas = window.GP_CARDS.draw({site:SITE, title:name.value.trim(), stops}); canvasWrap.replaceChildren(canvas); }).catch(() => canvasWrap.replaceChildren(h('p', {class:'gp-fine', text:'The picture could not be drawn offline. You can still copy the link.'})));
      name.oninput = () => { clearTimeout(name._t); name._t = setTimeout(draw, 250); };
      const png = () => new Promise(res => canvas ? canvas.toBlob(res, 'image/png') : res(null));
      const fileName = () => (name.value.trim() || 'haunted-road-trip').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
      const out = h('p', {class:'gp-note', role:'status', 'aria-live':'polite'});
      const say = (text, ok = true) => { out.className = 'gp-note ' + (ok ? 'ok' : 'bad'); out.textContent = text; };
      const shareText = () => `${name.value.trim() || 'A haunted road trip'}: ${stops.length} haunted ${stops.length === 1 ? 'stop' : 'stops'}`;
      const copy = async () => { const url = linkFor(); try { await navigator.clipboard.writeText(url); say('Link copied. Paste it anywhere. People see the stops, not your notes.'); } catch(e){ window.prompt('Copy this link', url); } };
      const targets = h('div', {class:'gp-row gp-share-targets', hidden:true});
      const showTargets = () => {
        const url = encodeURIComponent(linkFor()), text = encodeURIComponent(shareText());
        targets.replaceChildren(...[
          ['WhatsApp', `https://wa.me/?text=${text}%20${url}`], ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${url}`],
          ['X', `https://twitter.com/intent/tweet?text=${text}&url=${url}`], ['Email', `mailto:?subject=${text}&body=${text}%0A${url}`]
        ].map(([n, u]) => h('a', {class:'gp-btn ghost small', href:u, target:n === 'Email' ? null : '_blank', rel:'noopener'}, n)));
        targets.hidden = false;
        copy().then(() => out.scrollIntoView({block:'nearest', behavior:'smooth'}));
      };
      const phone = matchMedia('(pointer:coarse)').matches && !!navigator.share;
      body.append(h('p', {class:'gp-fine', text:'Only the place names and the title you type are shared. Your notes, dates, visited marks and account stay private.'}),
        h('label', {class:'gp-field'}, 'Title on the card', name), canvasWrap,
        h('div', {class:'gp-row'},
          h('button', {class:'gp-btn', type:'button', onclick:async () => {
            if(!phone) return showTargets(); // computers: share buttons and the link, no system share sheet
            const blob = await png(), url = linkFor(), text = shareText();
            const file = blob && typeof File !== 'undefined' ? new File([blob], fileName(), {type:'image/png'}) : null;
            try {
              if(file && navigator.canShare && navigator.canShare({files:[file]})) await navigator.share({files:[file], title:text, text:text + ' ' + url});
              else await navigator.share({title:text, text, url});
            } catch(e){ if(e.name !== 'AbortError') showTargets(); }
          }}, 'Share'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:async () => { const b = await png(); if(!b) return; const u = URL.createObjectURL(b); const a = h('a', {href:u, download:fileName()}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); say('Picture saved to your downloads.'); }}, 'Download picture'),
          h('button', {class:'gp-btn ghost', type:'button', onclick:copy}, 'Copy link')),
        targets, out,
        stops.length > 10 ? h('p', {class:'gp-fine', text:'The link holds the first 10 stops, which is all the route planner shows.'}) : '');
      draw();
    }, {wide:true});
  }

  // ── wiring ──
  function renderAll(){
    renderAccountButtons(); renderPill(); renderDashboard();
    $$('.gp-place-tools').forEach(mountPlaceTools);
  }
  const mo = new MutationObserver(() => {
    $$('.gp-exp:not([data-mounted])').forEach(mountExperiences);
    $$('.gp-place-tools:not([data-mounted])').forEach(el => { el.dataset.mounted = '1'; mountPlaceTools(el); });
  });
  function boot(){
    mo.observe(document.body, {childList:true, subtree:true});
    $$('.gp-exp:not([data-mounted])').forEach(mountExperiences);
    $$('.gp-place-tools').forEach(el => { el.dataset.mounted = '1'; mountPlaceTools(el); });
    renderAll();
    if(S.signedIn || authReturn) startAuth();
    else ready = true;
    if(location.hash === '#experiences') setTimeout(() => { const x = $('.gp-exp'); x && x.scrollIntoView(); }, 400);
  }
  window.GP = {signIn:signInDialog, signOut, shareCard, reviewDialog, myReviews:myReviewsDialog, flush, pull, renderAll, mountExperiences, get user(){ return user; }, get ready(){ return ready; }};
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
