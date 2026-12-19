// Ghost Planner storage switch. Loaded in <head>, before the app script.
// Signed out: saved places, route and notes stay in this browser's guest keys, as before.
// Signed in: the same app code reads and writes an account cache instead, keyed by site and account,
// so one person's data never lands in the guest keys or in another account.
(function(){
  'use strict';
  const C = window.GP_CONFIG || {};
  const SITE = C.site === 'us' ? 'us' : 'uk';
  const KEYS = SITE === 'uk' ? {bucket:'veil_bucket', route:'veil_route', notes:'veil_notes'} : {bucket:'gp_us_bucket', route:'gp_us_route', notes:'gp_us_notes'};
  const AUTH_KEY = 'gp-auth';
  const ls = {
    get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
    set(k, v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } },
    del(k){ try { localStorage.removeItem(k); } catch(e){} }
  };
  const cacheKey = uid => `gp_acct:${SITE}:${uid}`;
  const listeners = new Set();
  let uid = null, cache = null, saveTimer = null;

  // The session written by the Supabase client. Read it synchronously so the first paint already shows the right person's data.
  function storedSession(){
    try {
      const s = JSON.parse(ls.get(AUTH_KEY) || 'null');
      const user = s && (s.user || (s.currentSession && s.currentSession.user));
      return user && user.id ? {uid:user.id, email:user.email || '', meta:user.user_metadata || {}} : null;
    } catch(e){ return null; }
  }
  function blank(id){
    return {v:1, uid:id, site:SITE, places:{}, order:[], journal:{notes:'', updated_at:null}, trips:{}, activeTrip:null,
      dirty:{places:{}, journal:false, trips:{}, delTrips:{}}, conflicts:[], gone:{}, pulledAt:null, user:null};
  }
  function loadCache(id){
    try {
      const c = JSON.parse(ls.get(cacheKey(id)) || 'null');
      if(c && c.v === 1 && c.uid === id && c.site === SITE) return c;
    } catch(e){}
    return blank(id);
  }
  function persist(){
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if(cache) ls.set(cacheKey(uid), JSON.stringify(cache)); }, 50);
  }
  function persistNow(){ clearTimeout(saveTimer); if(cache) ls.set(cacheKey(uid), JSON.stringify(cache)); }
  function emit(kind){ listeners.forEach(f => { try { f(kind); } catch(e){ console.error(e); } }); }

  // Catalogue lookups. LOCATIONS is declared by the app script, which has run by the time these are called.
  function venue(id){
    let found = null;
    try { if(typeof LOCATIONS !== 'undefined') found = LOCATIONS.find(l => l && l.id === id) || null; } catch(e){}
    return found || (window.GP_VENUES && window.GP_VENUES[id]) || null;
  }
  function canonical(id){
    id = Number(id);
    try { if(SITE === 'uk' && typeof REPEATS !== 'undefined' && REPEATS[id]) return REPEATS[id]; } catch(e){}
    try { if(SITE === 'us' && typeof LEGACY_IDS !== 'undefined' && LEGACY_IDS[id]) return LEGACY_IDS[id]; } catch(e){}
    return id;
  }
  const stopOf = l => ({id:l.id, name:l.name, city:l.city, lat:l.lat, lng:l.lng, type:l.type, scare:l.scare});

  // ── turning the account cache into what the app expects, and back ──
  function bucketFromCache(){
    const ids = Object.keys(cache.places).map(Number).filter(id => { const p = cache.places[id]; return p.favourite || p.visited; });
    const pos = id => { const i = cache.order.indexOf(id); return i < 0 ? 1e9 : i; };
    ids.sort((a, b) => pos(a) - pos(b));
    return ids.map(id => { const p = cache.places[id], l = venue(id) || {};
      return {id, name:l.name || p.name || ('Place ' + id), city:l.city || p.city || '', scare:l.scare || 0, visited:!!p.visited, note:p.notes || ''}; });
  }
  function placesFromBucket(list){
    const seen = new Set();
    list.forEach(item => {
      if(!item || !item.id) return;
      const id = canonical(item.id);
      if(!venue(id) || seen.has(id)) return;
      seen.add(id);
      const old = cache.places[id], next = {...(old || {planned_for:null, updated_at:null}), favourite:!item.visited, visited:!!item.visited, notes:String(item.note || '').slice(0, 20000)};
      if(!old || old.favourite !== next.favourite || old.visited !== next.visited || (old.notes || '') !== next.notes){ cache.places[id] = next; cache.dirty.places[id] = true; }
    });
    // Taken off the list: forget the place unless a visit is planned there
    Object.keys(cache.places).map(Number).forEach(id => {
      const p = cache.places[id];
      if(seen.has(id) || !(p.favourite || p.visited)) return;
      if(p.planned_for){ cache.places[id] = {...p, favourite:false, visited:false}; }
      else { cache.gone[id] = p.updated_at; delete cache.places[id]; }
      cache.dirty.places[id] = true;
    });
    cache.order = [...seen];
  }
  function routeFromCache(){
    const t = cache.activeTrip && cache.trips[cache.activeTrip];
    return t ? t.venue_ids.map(venue).filter(Boolean).map(stopOf) : [];
  }
  function routeToCache(list){
    const ids = [...new Set(list.filter(Boolean).map(s => canonical(s.id)))].filter(id => venue(id)).slice(0, 100);
    let t = cache.activeTrip && cache.trips[cache.activeTrip];
    if(!ids.length){ cache.activeTrip = null; return; } // a cleared route leaves the saved trip alone
    if(!t){
      const id = (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
      t = cache.trips[id] = {id, title:'My road trip', venue_ids:[], planned_for:null, notes:'', updated_at:null};
      cache.activeTrip = id;
    }
    if(t.venue_ids.join() !== ids.join()){ t.venue_ids = ids; cache.dirty.trips[t.id] = true; }
  }

  // ── the storage the app talks to ──
  const store = {
    site:SITE, keys:KEYS, authKey:AUTH_KEY,
    get uid(){ return uid; },
    get cache(){ return cache; },
    get signedIn(){ return !!uid; },
    get(key){
      if(!uid) return ls.get(key);
      if(key === KEYS.bucket) return JSON.stringify(bucketFromCache());
      if(key === KEYS.route) return JSON.stringify(routeFromCache());
      if(key === KEYS.notes) return cache.journal.notes || '';
      return ls.get(key);
    },
    set(key, value){
      if(!uid) return ls.set(key, value);
      if(key === KEYS.bucket){ let list = []; try { list = JSON.parse(value) || []; } catch(e){} placesFromBucket(list); }
      else if(key === KEYS.route){ let list = []; try { list = JSON.parse(value) || []; } catch(e){} routeToCache(list); }
      else if(key === KEYS.notes){ const v = String(value || '').slice(0, 200000); if(v !== cache.journal.notes){ cache.journal.notes = v; cache.dirty.journal = true; } }
      else return ls.set(key, value);
      persist(); emit('local');
      return true;
    },
    guest(key){ return ls.get(key); }, // the guest copy, even while signed in
    session:storedSession,
    enter(id){ // switch to an account. Returns true when the person changed
      if(uid === id) return false;
      if(uid) persistNow();
      uid = id; cache = loadCache(id);
      emit('enter'); return true;
    },
    leave(clear){ // back to guest mode. clear removes this account's cache from the browser
      if(!uid) return;
      if(clear) ls.del(cacheKey(uid)); else persistNow();
      uid = null; cache = null; emit('leave');
    },
    save(){ persist(); },
    saveNow:persistNow,
    pending(){
      if(!cache) return 0;
      const d = cache.dirty;
      return Object.keys(d.places).length + Object.keys(d.trips).length + Object.keys(d.delTrips).length + (d.journal ? 1 : 0);
    },
    on(f){ listeners.add(f); return () => listeners.delete(f); },
    emit, venue, canonical, stopOf,
    // place facets the old lists do not cover: planned visit dates
    setPlan(id, date){
      if(!uid) return false;
      id = canonical(id); if(!venue(id)) return false;
      const p = cache.places[id] || {favourite:false, visited:false, notes:'', updated_at:null};
      cache.places[id] = {...p, planned_for:date || null};
      if(!date && !p.favourite && !p.visited && !p.notes){ cache.gone[id] = p.updated_at; delete cache.places[id]; }
      cache.dirty.places[id] = true; persist(); emit('local'); return true;
    },
    // road trips: the one open in the route planner, and new ones from shared links (never overwriting a saved trip)
    activeTrip(){ return uid && cache.activeTrip ? cache.trips[cache.activeTrip] || null : null; },
    newTrip(title, ids){
      if(!uid) return null;
      ids = [...new Set(ids.map(canonical))].filter(id => venue(id)).slice(0, 100);
      if(!ids.length) return null;
      const id = crypto.randomUUID();
      cache.trips[id] = {id, title:String(title || 'My road trip').trim().slice(0, 120) || 'My road trip', venue_ids:ids, planned_for:null, notes:'', updated_at:null};
      cache.activeTrip = id; cache.dirty.trips[id] = true; persist(); emit('local'); return id;
    },
    renameTrip(id, title){
      const t = uid && cache.trips[id]; title = String(title || '').trim().slice(0, 120);
      if(!t || !title || t.title === title) return false;
      t.title = title; cache.dirty.trips[id] = true; persist(); emit('local'); return true;
    },
    // a whole facet change from the dashboard (want / been / notes)
    setPlace(id, patch){
      if(!uid) return false;
      id = canonical(id); if(!venue(id)) return false;
      const p = cache.places[id] || {favourite:false, visited:false, planned_for:null, notes:'', updated_at:null};
      const next = {...p, ...patch};
      if(!next.favourite && !next.visited && !next.planned_for && !next.notes){ cache.gone[id] = p.updated_at; delete cache.places[id]; }
      else { cache.places[id] = next; if((next.favourite || next.visited) && !cache.order.includes(id)) cache.order.push(id); }
      cache.dirty.places[id] = true; persist(); emit('local'); return true;
    }
  };
  // Start in the right mode straight away
  const s = storedSession();
  if(s && C.url && C.key){ uid = s.uid; cache = loadCache(s.uid); }
  window.GP_STORE = store;
})();
