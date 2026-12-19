// Ghost Planner share cards: collectable travel posters for a road trip.
// All artwork is drawn here in code, original to Ghost Planner, so it can be shared freely.
// draw({site, title, stops, width, height, canvas}) returns a canvas. 1080x1350 for downloads, 1200x630 for link previews.
(function(root){
  'use strict';
  const UK = {sky:['#0b1626', '#15283b', '#24425e'], ink:'#15283b', cream:'#f3e7cf', paper:'#efe0c2', amber:'#f2b84b', red:'#a8331f', moon:'#f6edd2'};
  const US = {paper:'#f6e7c1', ink:'#1d3940', teal:'#1f8a8f', red:'#c8452c', mustard:'#e6a531', sky:['#f7d79b', '#f0a868', '#d9674a'], night:['#1b2c3a', '#2f4f63', '#7d6b8f']};
  const SERIF = '"GP Baskerville", Georgia, "Times New Roman", serif', SLAB = '"GP Slab", Impact, "Arial Black", serif';
  const FONTS = [['GP Baskerville', 'baskerville-400.woff2', {}], ['GP Baskerville', 'baskerville-400-italic.woff2', {style:'italic'}], ['GP Baskerville', 'baskerville-700.woff2', {weight:'700'}], ['GP Slab', 'alfa-slab-one.woff2', {}]];
  let fontsReady = null;
  // Load the card fonts once (browser). Drawing before they arrive would fall back to Georgia.
  function ready(root){
    if(fontsReady) return fontsReady;
    if(typeof FontFace === 'undefined' || typeof document === 'undefined') return (fontsReady = Promise.resolve());
    fontsReady = Promise.all(FONTS.map(([family, file, d]) => new FontFace(family, `url(${root || '/'}fonts/cards/${file})`, d).load().then(f => document.fonts.add(f)).catch(() => null)));
    return fontsReady;
  }
  const US_REGION = {
    newengland:['Maine', 'New Hampshire', 'Vermont', 'Massachusetts', 'Rhode Island', 'Connecticut'],
    midatlantic:['New York', 'New Jersey', 'Pennsylvania', 'Delaware', 'Maryland', 'Washington DC', 'District of Columbia', 'Virginia', 'West Virginia'],
    south:['North Carolina', 'South Carolina', 'Georgia', 'Florida', 'Alabama', 'Mississippi', 'Louisiana', 'Tennessee', 'Kentucky', 'Arkansas'],
    midwest:['Ohio', 'Indiana', 'Illinois', 'Michigan', 'Wisconsin', 'Minnesota', 'Iowa', 'Missouri', 'Kansas', 'Nebraska', 'South Dakota', 'North Dakota', 'Oklahoma'],
    west:['Texas', 'New Mexico', 'Arizona', 'Nevada', 'Utah', 'Colorado', 'Wyoming', 'Montana', 'Idaho'],
    pacific:['California', 'Oregon', 'Washington', 'Alaska', 'Hawaii']
  };
  function pick(list){ const n = {}; list.forEach(x => n[x] = (n[x] || 0) + 1); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }
  function theme(site, stops){
    if(site === 'uk'){
      const region = pick(stops.map(s => s.region)) || 'England', city = pick(stops.map(s => s.city));
      if(region === 'Scotland') return 'scotland';
      if(region === 'Wales') return 'wales';
      if(region === 'Ireland' || region === 'Northern Ireland') return 'ireland';
      if(/London/i.test(city || '')) return 'london';
      return 'shambles';
    }
    const states = stops.map(s => s.region);
    const r = pick(states.map(st => Object.keys(US_REGION).find(k => US_REGION[k].includes(st)) || 'midwest'));
    return r || 'midwest';
  }
  // deterministic randomness, so the same trip always draws the same picture
  function rng(seed){ let x = 0; for(const c of seed) x = (x * 31 + c.charCodeAt(0)) >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function fitText(ctx, text, maxW, size, min, font){
    let s = size; ctx.font = font(s);
    while(ctx.measureText(text).width > maxW && s > min){ s -= 2; ctx.font = font(s); }
    return s;
  }
  // Largest size at which the text fits in maxLines lines of maxW
  function fitBlock(ctx, text, maxW, size, min, maxLines, font){
    for(let s = size; s >= min; s -= 2){ ctx.font = font(s); const lines = wrap(ctx, text, maxW, 99); if(lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return {size:s, lines}; }
    ctx.font = font(min); return {size:min, lines:wrap(ctx, text, maxW, maxLines)};
  }
  function wrap(ctx, text, maxW, maxLines){
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for(const w of words){
      const t = line ? line + ' ' + w : w;
      if(ctx.measureText(t).width <= maxW || !line) line = t; else { lines.push(line); line = w; }
    }
    if(line) lines.push(line);
    if(lines.length > maxLines){ const keep = lines.slice(0, maxLines); let last = keep[maxLines - 1]; while(ctx.measureText(last + '…').width > maxW && last.length) last = last.slice(0, -1); keep[maxLines - 1] = last.trimEnd() + '…'; return keep; }
    return lines;
  }
  function ghost(ctx, x, y, s, fill, eye){
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100);
    ctx.beginPath(); ctx.moveTo(0, 40); ctx.bezierCurveTo(0, -18, 80, -18, 80, 40); ctx.lineTo(80, 96);
    for(let i = 0; i < 4; i++) ctx.quadraticCurveTo(70 - i * 20, 82 - (i % 2) * 6, 60 - i * 20, 96);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.fillStyle = eye; ctx.beginPath(); ctx.ellipse(28, 40, 6, 9, 0, 0, Math.PI * 2); ctx.ellipse(52, 40, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function grain(ctx, W, H, r, alpha){
    ctx.save(); ctx.globalAlpha = alpha;
    for(let i = 0; i < W * H / 900; i++){ ctx.fillStyle = r() > .5 ? '#000' : '#fff'; ctx.fillRect(r() * W, r() * H, 1.4, 1.4); }
    ctx.restore();
  }

  // ── UK scenes: moonlit night, midnight blue, amber lamps ──
  function ukSky(ctx, x, y, w, h, r){
    const g = ctx.createLinearGradient(0, y, 0, y + h); UK.sky.forEach((c, i) => g.addColorStop(i / 2, c));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    for(let i = 0; i < 90; i++){ ctx.fillStyle = `rgba(246,237,210,${.25 + r() * .6})`; const s = r() * 2.2 + .4; ctx.fillRect(x + r() * w, y + r() * h * .6, s, s); }
    const mx = x + w * .72, my = y + h * .24, mr = Math.min(w, h) * .11;
    const glow = ctx.createRadialGradient(mx, my, mr * .6, mx, my, mr * 3.6);
    glow.addColorStop(0, 'rgba(246,237,210,.45)'); glow.addColorStop(1, 'rgba(246,237,210,0)');
    ctx.fillStyle = glow; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = UK.moon; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(21,40,59,.12)'; [[-.3, -.2, .22], [.25, .2, .16], [-.05, .35, .1]].forEach(([a, b, c]) => { ctx.beginPath(); ctx.arc(mx + a * mr, my + b * mr, c * mr, 0, Math.PI * 2); ctx.fill(); });
    // a wisp of cloud across the moon
    ctx.fillStyle = 'rgba(36,66,94,.75)';
    for(let i = 0; i < 3; i++){ ctx.beginPath(); ctx.ellipse(mx - mr * 1.2 + i * mr * .9, my + mr * .55 + (i % 2) * 8, mr * .9, mr * .16, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  function lamp(ctx, x, y, s){
    const g = ctx.createRadialGradient(x, y, 1, x, y, s * 5); g.addColorStop(0, 'rgba(242,184,75,.85)'); g.addColorStop(1, 'rgba(242,184,75,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = UK.amber; ctx.fillRect(x - s * .5, y - s * .7, s, s * 1.4);
    ctx.fillStyle = '#0b1626'; ctx.fillRect(x - s * .7, y - s * .95, s * 1.4, s * .3); ctx.fillRect(x - s * .12, y + s * .7, s * .24, s * 1.6);
  }
  function shambles(ctx, x, y, w, h, r){
    // a narrow medieval street: jettied timber houses leaning in from both sides
    const base = y + h, cx = x + w / 2;
    ctx.fillStyle = '#0d1b2b'; ctx.fillRect(cx - w * .06, y + h * .48, w * .12, h * .52); // the far end of the lane
    for(const side of [-1, 1]){
      for(let i = 0; i < 4; i++){
        const near = 1 - i * .22, bw = w * .2 * near, top = y + h * (.18 + i * .1), inner = cx + side * (w * .07 + i * w * .02);
        const outer = inner + side * bw * 1.15;
        ctx.fillStyle = i % 2 ? '#0f2032' : '#13263a';
        ctx.beginPath();
        // each storey steps out over the one below
        const floors = 3; let px = outer, py = base;
        ctx.moveTo(px, py);
        for(let f = 0; f <= floors; f++){ const fy = base - (base - top) * (f / floors); const jut = inner - side * (floors - f) * 0 + side * f * bw * .08; ctx.lineTo(jut, fy); }
        ctx.lineTo(inner + side * floors * bw * .08 - side * bw * .5, top - bw * .45); // gable
        ctx.lineTo(outer, top); ctx.closePath(); ctx.fill();
        // timber lines and lit windows
        ctx.strokeStyle = 'rgba(243,231,207,.12)'; ctx.lineWidth = 2;
        for(let f = 1; f < floors; f++){ const fy = base - (base - top) * (f / floors); ctx.beginPath(); ctx.moveTo(outer, fy); ctx.lineTo(inner + side * f * bw * .08, fy); ctx.stroke(); }
        for(let f = 0; f < floors; f++){
          if(r() < .45){ const fy = base - (base - top) * ((f + .55) / floors), wx = (outer + inner) / 2 + side * bw * .05;
            ctx.fillStyle = `rgba(242,184,75,${.55 + r() * .4})`; ctx.fillRect(wx - bw * .09, fy - bw * .1, bw * .18, bw * .2);
            ctx.fillStyle = 'rgba(13,27,43,.9)'; ctx.fillRect(wx - 1, fy - bw * .1, 2, bw * .2); }
        }
      }
    }
    lamp(ctx, cx - w * .2, y + h * .62, w * .018); lamp(ctx, cx + w * .16, y + h * .7, w * .014);
    // cobbles
    ctx.fillStyle = '#0a1522'; ctx.beginPath(); ctx.moveTo(cx - w * .08, y + h * .9); ctx.lineTo(cx + w * .08, y + h * .9); ctx.lineTo(x + w * .85, base); ctx.lineTo(x + w * .15, base); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(242,184,75,.16)'; ctx.lineWidth = 1.5;
    for(let i = 0; i < 6; i++){ const yy = y + h * .9 + i * h * .018; ctx.beginPath(); ctx.moveTo(cx - w * (.1 + i * .06), yy); ctx.lineTo(cx + w * (.1 + i * .06), yy); ctx.stroke(); }
  }
  function london(ctx, x, y, w, h, r){
    const base = y + h; ctx.fillStyle = '#0d1b2b';
    // river, bridge towers, dome
    ctx.beginPath(); ctx.moveTo(x, base);
    const towers = [[.18, .42], [.32, .42]];
    ctx.lineTo(x, base - h * .25);
    for(let i = 0; i < 12; i++) ctx.lineTo(x + w * i / 12, base - h * (.22 + r() * .12));
    ctx.lineTo(x + w, base - h * .25); ctx.lineTo(x + w, base); ctx.fill();
    towers.forEach(([a, t]) => { ctx.fillRect(x + w * a, base - h * t - h * .12, w * .05, h * t); ctx.beginPath(); ctx.moveTo(x + w * a - w * .006, base - h * t - h * .12); ctx.lineTo(x + w * (a + .025), base - h * t - h * .22); ctx.lineTo(x + w * (a + .056), base - h * t - h * .12); ctx.fill(); });
    ctx.fillRect(x + w * .18, base - h * .36, w * .2, h * .02);
    ctx.beginPath(); ctx.arc(x + w * .64, base - h * .36, w * .07, Math.PI, 0); ctx.fill(); ctx.fillRect(x + w * .57, base - h * .36, w * .14, h * .1); ctx.fillRect(x + w * .637, base - h * .5, w * .006, h * .06);
    ctx.fillStyle = '#0a1522'; ctx.fillRect(x, base - h * .12, w, h * .12);
    for(let i = 0; i < 18; i++){ ctx.fillStyle = `rgba(242,184,75,${.2 + r() * .4})`; ctx.fillRect(x + r() * w, base - h * (.1 - r() * .08), w * .03, 2); }
    lamp(ctx, x + w * .86, base - h * .3, w * .016);
  }
  function scotland(ctx, x, y, w, h, r){
    const base = y + h; ctx.fillStyle = '#0d1b2b';
    ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base - h * .3); ctx.lineTo(x + w * .3, base - h * .48); ctx.lineTo(x + w * .55, base - h * .42); ctx.lineTo(x + w * .78, base - h * .3); ctx.lineTo(x + w, base - h * .25); ctx.lineTo(x + w, base); ctx.fill();
    const cx = x + w * .26, cy = base - h * .48;
    ctx.fillRect(cx, cy - h * .16, w * .3, h * .16);
    [[0, .26], [.1, .2], [.22, .3]].forEach(([a, t]) => { ctx.fillRect(cx + w * a, cy - h * t, w * .07, h * t); for(let k = 0; k < 3; k++) ctx.fillRect(cx + w * a + k * w * .025, cy - h * t - h * .02, w * .016, h * .02); });
    for(let i = 0; i < 7; i++) if(r() < .6){ ctx.fillStyle = `rgba(242,184,75,${.5 + r() * .4})`; ctx.fillRect(cx + w * (.02 + r() * .26), cy - h * (.04 + r() * .1), w * .012, h * .022); }
    ctx.fillStyle = '#0a1522'; ctx.fillRect(x, base - h * .08, w, h * .08);
    lamp(ctx, x + w * .82, base - h * .2, w * .015);
  }
  function wales(ctx, x, y, w, h, r){
    const base = y + h; ctx.fillStyle = '#122437';
    ctx.beginPath(); ctx.moveTo(x, base - h * .3); ctx.lineTo(x + w * .2, base - h * .56); ctx.lineTo(x + w * .42, base - h * .38); ctx.lineTo(x + w * .66, base - h * .62); ctx.lineTo(x + w, base - h * .34); ctx.lineTo(x + w, base); ctx.lineTo(x, base); ctx.fill();
    ctx.fillStyle = '#0d1b2b'; const cx = x + w * .5, cy = base - h * .2;
    ctx.fillRect(cx - w * .22, cy - h * .1, w * .44, h * .1);
    [-.22, -.08, .06, .16].forEach((a, i) => { const t = .18 + (i % 2) * .05; ctx.beginPath(); ctx.arc(cx + w * (a + .03), cy - h * t, w * .03, Math.PI, 0); ctx.rect(cx + w * a, cy - h * t, w * .06, h * t); ctx.fill(); });
    ctx.fillStyle = 'rgba(242,184,75,.75)'; ctx.fillRect(cx - w * .02, cy - h * .07, w * .02, h * .04);
    ctx.fillStyle = '#0a1522'; ctx.fillRect(x, base - h * .06, w, h * .06);
  }
  function ireland(ctx, x, y, w, h, r){
    const base = y + h;
    [['#122437', .42], ['#0f2032', .3], ['#0b1828', .18]].forEach(([c, t], i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, base); for(let k = 0; k <= 10; k++) ctx.lineTo(x + w * k / 10, base - h * t - Math.sin(k * .9 + i) * h * .04); ctx.lineTo(x + w, base); ctx.fill(); });
    ctx.fillStyle = '#0b1828'; const tx = x + w * .3, ty = base - h * .3;
    ctx.fillRect(tx, ty - h * .34, w * .06, h * .34); ctx.beginPath(); ctx.moveTo(tx - w * .005, ty - h * .34); ctx.lineTo(tx + w * .03, ty - h * .43); ctx.lineTo(tx + w * .065, ty - h * .34); ctx.fill();
    ctx.fillStyle = 'rgba(242,184,75,.7)'; ctx.fillRect(tx + w * .022, ty - h * .26, w * .016, h * .03);
    lamp(ctx, x + w * .74, base - h * .26, w * .014);
  }
  const UK_SCENES = {shambles, london, scotland, wales, ireland};

  // ── US scenes: vintage postcard, warm dusk ──
  function usSky(ctx, x, y, w, h, night){
    const g = ctx.createLinearGradient(0, y, 0, y + h); (night ? US.night : US.sky).forEach((c, i) => g.addColorStop(i / 2, c));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = night ? '#f6edd2' : '#fbe9b8'; ctx.beginPath(); ctx.arc(x + w * .74, y + h * .3, Math.min(w, h) * .12, 0, Math.PI * 2); ctx.fill();
    if(!night){ ctx.strokeStyle = 'rgba(251,233,184,.35)'; ctx.lineWidth = 6; for(let i = 0; i < 12; i++){ const a = Math.PI + i * Math.PI / 11; ctx.beginPath(); ctx.moveTo(x + w * .74 + Math.cos(a) * w * .16, y + h * .3 + Math.sin(a) * w * .16); ctx.lineTo(x + w * .74 + Math.cos(a) * w * .4, y + h * .3 + Math.sin(a) * w * .4); ctx.stroke(); } }
  }
  function newengland(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, true); const base = y + h;
    ctx.fillStyle = '#2f4f63'; ctx.fillRect(x, base - h * .2, w, h * .2);
    ctx.fillStyle = '#1b2c3a'; ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base - h * .28); ctx.lineTo(x + w * .35, base - h * .3); ctx.lineTo(x + w * .45, base - h * .18); ctx.lineTo(x + w * .45, base); ctx.fill();
    const lx = x + w * .2; ctx.fillStyle = '#f3e4c0'; ctx.beginPath(); ctx.moveTo(lx, base - h * .3); ctx.lineTo(lx + w * .03, base - h * .72); ctx.lineTo(lx + w * .08, base - h * .72); ctx.lineTo(lx + w * .11, base - h * .3); ctx.fill();
    ctx.fillStyle = US.red; [.42, .56].forEach(t => ctx.fillRect(lx + w * .02, base - h * t, w * .07, h * .05));
    ctx.fillStyle = '#1b2c3a'; ctx.fillRect(lx + w * .025, base - h * .8, w * .06, h * .08);
    const g = ctx.createRadialGradient(lx + w * .055, base - h * .76, 2, lx + w * .055, base - h * .76, w * .4); g.addColorStop(0, 'rgba(242,184,75,.9)'); g.addColorStop(1, 'rgba(242,184,75,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx + w * .055, base - h * .76); ctx.lineTo(x + w * .9, base - h * .9); ctx.lineTo(x + w * .9, base - h * .6); ctx.fill();
    ctx.strokeStyle = 'rgba(246,237,210,.35)'; ctx.lineWidth = 2; for(let i = 0; i < 6; i++){ const yy = base - h * (.04 + i * .03); ctx.beginPath(); ctx.moveTo(x + w * (.5 + r() * .1), yy); ctx.lineTo(x + w * (.7 + r() * .25), yy); ctx.stroke(); }
  }
  function south(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, true); const base = y + h;
    ctx.fillStyle = '#16242f'; ctx.fillRect(x, base - h * .14, w, h * .14);
    const hx = x + w * .5; ctx.fillStyle = '#e9dcc0'; ctx.fillRect(hx - w * .2, base - h * .42, w * .4, h * .3);
    ctx.fillStyle = '#16242f'; ctx.beginPath(); ctx.moveTo(hx - w * .23, base - h * .42); ctx.lineTo(hx, base - h * .54); ctx.lineTo(hx + w * .23, base - h * .42); ctx.fill();
    ctx.fillStyle = '#f6efe0'; for(let i = 0; i < 6; i++) ctx.fillRect(hx - w * .18 + i * w * .07, base - h * .4, w * .018, h * .28);
    ctx.fillStyle = 'rgba(242,184,75,.85)'; for(let i = 0; i < 5; i++) if(r() < .6) ctx.fillRect(hx - w * .15 + i * w * .07, base - h * .33, w * .03, h * .05);
    for(const side of [0, 1]){ const tx = side ? x + w * .9 : x + w * .1;
      ctx.fillStyle = '#16242f'; ctx.fillRect(tx - w * .02, base - h * .5, w * .04, h * .4);
      for(let i = 0; i < 14; i++){ ctx.beginPath(); ctx.ellipse(tx + (r() - .5) * w * .35, base - h * (.5 + r() * .25), w * .09, h * .05, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(150,170,150,.55)'; ctx.lineWidth = 2; for(let i = 0; i < 16; i++){ const sx = tx + (r() - .5) * w * .32, sy = base - h * (.42 + r() * .2); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 4, sy + h * .06, sx - 2, sy + h * (.08 + r() * .06)); ctx.stroke(); } }
  }
  function west(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, false); const base = y + h;
    ctx.fillStyle = '#b4573a'; ctx.beginPath(); ctx.moveTo(x, base - h * .3); ctx.lineTo(x + w * .08, base - h * .48); ctx.lineTo(x + w * .3, base - h * .48); ctx.lineTo(x + w * .36, base - h * .3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w * .55, base - h * .3); ctx.lineTo(x + w * .6, base - h * .56); ctx.lineTo(x + w * .66, base - h * .56); ctx.lineTo(x + w * .7, base - h * .3); ctx.fill();
    ctx.fillStyle = '#d88a52'; ctx.fillRect(x, base - h * .3, w, h * .3);
    ctx.fillStyle = '#7a3a2a'; ctx.fillRect(x, base - h * .1, w, h * .1);
    const cac = (cx, s) => { ctx.fillStyle = '#2f5a3a'; ctx.fillRect(cx - s * .1, base - h * .1 - s, s * .2, s); ctx.fillRect(cx - s * .38, base - h * .1 - s * .7, s * .14, s * .35); ctx.fillRect(cx - s * .38, base - h * .1 - s * .42, s * .3, s * .12); ctx.fillRect(cx + s * .24, base - h * .1 - s * .8, s * .14, s * .4); ctx.fillRect(cx + s * .08, base - h * .1 - s * .5, s * .3, s * .12); };
    cac(x + w * .2, h * .3); cac(x + w * .84, h * .22);
    // a lone ghost-town saloon
    ctx.fillStyle = '#5b3424'; ctx.fillRect(x + w * .42, base - h * .26, w * .18, h * .16); ctx.fillRect(x + w * .44, base - h * .32, w * .14, h * .06);
    ctx.fillStyle = 'rgba(242,184,75,.8)'; ctx.fillRect(x + w * .47, base - h * .21, w * .03, h * .05); ctx.fillRect(x + w * .53, base - h * .21, w * .03, h * .05);
  }
  function midwest(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, false); const base = y + h;
    for(let i = 0; i < 5; i++){ ctx.fillStyle = i % 2 ? '#c99a3e' : '#a9852f'; ctx.beginPath(); ctx.moveTo(x, base - h * (.3 - i * .06)); ctx.lineTo(x + w, base - h * (.26 - i * .06)); ctx.lineTo(x + w, base); ctx.lineTo(x, base); ctx.fill(); }
    const bx = x + w * .36; ctx.fillStyle = US.red; ctx.fillRect(bx, base - h * .42, w * .26, h * .22);
    ctx.beginPath(); ctx.moveTo(bx - w * .02, base - h * .42); ctx.lineTo(bx + w * .05, base - h * .54); ctx.lineTo(bx + w * .21, base - h * .54); ctx.lineTo(bx + w * .28, base - h * .42); ctx.fill();
    ctx.strokeStyle = '#f6e7c1'; ctx.lineWidth = 4; ctx.strokeRect(bx + w * .09, base - h * .34, w * .08, h * .14); ctx.beginPath(); ctx.moveTo(bx + w * .09, base - h * .34); ctx.lineTo(bx + w * .17, base - h * .2); ctx.moveTo(bx + w * .17, base - h * .34); ctx.lineTo(bx + w * .09, base - h * .2); ctx.stroke();
    const wx = x + w * .8; ctx.strokeStyle = '#3b3a36'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(wx - w * .04, base - h * .2); ctx.lineTo(wx, base - h * .62); ctx.lineTo(wx + w * .04, base - h * .2); ctx.stroke();
    for(let i = 0; i < 8; i++){ const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(wx, base - h * .62); ctx.lineTo(wx + Math.cos(a) * w * .07, base - h * .62 + Math.sin(a) * w * .07); ctx.stroke(); }
  }
  function midatlantic(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, true); const base = y + h;
    let px = x; while(px < x + w){ const bw = w * (.08 + r() * .07), bh = h * (.3 + r() * .4); ctx.fillStyle = r() > .5 ? '#6e3b2e' : '#5a2f26'; ctx.fillRect(px, base - bh, bw, bh);
      for(let yy = base - bh + h * .04; yy < base - h * .04; yy += h * .06) for(let xx = px + bw * .15; xx < px + bw - bw * .2; xx += bw * .3) if(r() < .4){ ctx.fillStyle = 'rgba(242,184,75,.85)'; ctx.fillRect(xx, yy, bw * .14, h * .03); }
      px += bw + 2; }
    ctx.fillStyle = '#16242f'; ctx.fillRect(x + w * .45, base - h * .78, w * .1, h * .78); ctx.beginPath(); ctx.moveTo(x + w * .45, base - h * .78); ctx.lineTo(x + w * .5, base - h * .9); ctx.lineTo(x + w * .55, base - h * .78); ctx.fill();
    ctx.fillStyle = '#f6edd2'; ctx.beginPath(); ctx.arc(x + w * .5, base - h * .66, w * .03, 0, Math.PI * 2); ctx.fill();
  }
  function pacific(ctx, x, y, w, h, r){
    usSky(ctx, x, y, w, h, false); const base = y + h;
    ctx.fillStyle = '#2f6f7a'; ctx.fillRect(x, base - h * .28, w, h * .28);
    ctx.strokeStyle = 'rgba(246,231,193,.5)'; ctx.lineWidth = 3; for(let i = 0; i < 5; i++){ ctx.beginPath(); for(let k = 0; k <= 20; k++) ctx.lineTo(x + w * k / 20, base - h * (.22 - i * .04) + Math.sin(k + i) * 4); ctx.stroke(); }
    ctx.fillStyle = '#1d3940'; ctx.beginPath(); ctx.moveTo(x + w * .55, base); ctx.lineTo(x + w * .6, base - h * .4); ctx.lineTo(x + w, base - h * .5); ctx.lineTo(x + w, base); ctx.fill();
    for(let i = 0; i < 5; i++){ const tx = x + w * (.66 + i * .07), th = h * (.3 + r() * .2); ctx.beginPath(); ctx.moveTo(tx, base - h * .42 - th); ctx.lineTo(tx - w * .03, base - h * .38); ctx.lineTo(tx + w * .03, base - h * .38); ctx.fill(); }
    ctx.fillStyle = '#e9dcc0'; ctx.fillRect(x + w * .1, base - h * .44, w * .2, h * .16); ctx.fillStyle = '#1d3940'; ctx.beginPath(); ctx.moveTo(x + w * .08, base - h * .44); ctx.lineTo(x + w * .2, base - h * .56); ctx.lineTo(x + w * .32, base - h * .44); ctx.fill();
    ctx.fillStyle = 'rgba(242,184,75,.85)'; ctx.fillRect(x + w * .14, base - h * .4, w * .04, h * .05); ctx.fillRect(x + w * .22, base - h * .4, w * .04, h * .05);
  }
  const US_SCENES = {newengland, midatlantic, south, midwest, west, pacific};

  function summary(site, stops){
    const regions = [...new Set(stops.map(s => s.region))], cities = [...new Set(stops.map(s => s.city))];
    const bits = [plural(stops.length, 'haunted stop')];
    if(regions.length > 1) bits.push(site === 'uk' ? `${regions.length} nations` : plural(regions.length, 'state'));
    else bits.push(regions[0]);
    if(cities.length > 1) bits.push(plural(cities.length, 'town'));
    return bits.join(' · ');
  }
  function autoTitle(site, stops){
    const city = pick(stops.map(s => s.city)), region = pick(stops.map(s => s.region));
    const all = stops.every(s => s.city === city);
    return site === 'uk' ? `${all ? city : region} After Dark` : `${all ? city : region} After Midnight`;
  }

  function drawUK(ctx, W, H, o){
    const r = rng(o.title + o.stops.map(s => s.id).join('-')), land = W > H;
    ctx.fillStyle = UK.paper; ctx.fillRect(0, 0, W, H);
    const pad = Math.round(Math.min(W, H) * .035);
    const art = land ? {x:pad, y:pad, w:W * .52 - pad, h:H - pad * 2} : {x:pad, y:pad, w:W - pad * 2, h:H * .45};
    ctx.save(); ctx.beginPath(); ctx.rect(art.x, art.y, art.w, art.h); ctx.clip();
    ukSky(ctx, art.x, art.y, art.w, art.h, r);
    (UK_SCENES[o.scene || theme('uk', o.stops)] || shambles)(ctx, art.x, art.y + art.h * .18, art.w, art.h * .82, r);
    ghost(ctx, art.x + art.w * .1, art.y + art.h * .1, Math.min(art.w, art.h) * .09, 'rgba(246,237,210,.28)', 'rgba(21,40,59,.5)');
    ctx.restore();
    ctx.strokeStyle = UK.ink; ctx.lineWidth = Math.max(4, W * .004); ctx.strokeRect(art.x, art.y, art.w, art.h);
    // the type panel
    const tx = land ? art.x + art.w + pad * 1.4 : pad * 1.8, tw = land ? W - tx - pad * 1.6 : W - pad * 3.6;
    let ty = land ? pad * 2.2 : art.y + art.h + pad * 1.6;
    ctx.fillStyle = UK.red; ctx.textBaseline = 'top'; fitText(ctx, 'GHOST PLANNER  ·  A HAUNTED ROAD TRIP', tw, Math.round(W * (land ? .02 : .026)), 10, n => `700 ${n}px ${SERIF}`);
    ctx.fillText('GHOST PLANNER  ·  A HAUNTED ROAD TRIP', tx, ty); ty += W * (land ? .036 : .045);
    const title = (o.title || autoTitle('uk', o.stops)).toUpperCase();
    ctx.fillStyle = UK.ink;
    const fit = fitBlock(ctx, title, tw, Math.round(W * (land ? .054 : .075)), Math.round(W * (land ? .03 : .045)), land ? 3 : 2, n => `700 ${n}px ${SERIF}`);
    fit.lines.forEach(line => { ctx.fillText(line, tx, ty); ty += fit.size * 1.12; });
    ty += W * .012;
    ctx.fillStyle = '#4a3b2a'; ctx.font = `italic ${Math.round(W * (land ? .021 : .03))}px ${SERIF}`; ctx.fillText(o.subtitle || summary('uk', o.stops), tx, ty); ty += W * (land ? .04 : .052);
    ctx.strokeStyle = UK.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty); ctx.stroke(); ty += W * .018;
    const fs = Math.round(W * (land ? .019 : .024)), room = Math.max(1, Math.floor((H - pad * 3 - ty) / (fs * 1.5))), maxRows = Math.min(land ? 7 : 8, room), rows = o.stops.slice(0, o.stops.length > maxRows ? maxRows - 1 : maxRows);
    if(o.lines){ ctx.fillStyle = UK.ink; o.lines.forEach(t => { fitText(ctx, t, tw, Math.round(fs * 1.15), 10, n => `${n}px ${SERIF}`); ctx.fillText(t, tx, ty); ty += fs * 1.8; }); rows.length = 0; }
    rows.forEach((s, i) => {
      ctx.fillStyle = UK.red; ctx.font = `700 ${fs}px ${SERIF}`; ctx.fillText(String(i + 1).padStart(2, '0'), tx, ty);
      ctx.fillStyle = UK.ink; ctx.font = `${fs}px ${SERIF}`; let name = s.name + (s.name.includes(s.city) ? '' : `, ${s.city}`);
      while(ctx.measureText(name).width > tw - fs * 2.2 && name.length > 4) name = name.slice(0, -2).trimEnd() + '…';
      ctx.fillText(name, tx + fs * 2, ty); ty += fs * 1.5;
    });
    if(!o.lines && o.stops.length > rows.length){ ctx.fillStyle = '#4a3b2a'; ctx.font = `italic ${fs}px ${SERIF}`; ctx.fillText(`and ${o.stops.length - rows.length} more haunts`, tx + fs * 2, ty); }
    // the mark
    const my = H - pad * 1.45;
    ghost(ctx, W - pad * 1.8 - W * .035, my - W * .035, W * .035, UK.ink, UK.paper);
    ctx.fillStyle = UK.ink; ctx.font = `700 ${Math.round(W * (land ? .018 : .024))}px ${SERIF}`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('ghostplanner.app', W - pad * 2.2 - W * .04, my); ctx.textAlign = 'left';
    grain(ctx, W, H, r, .05);
    ctx.strokeStyle = UK.ink; ctx.lineWidth = Math.max(3, W * .003); ctx.strokeRect(pad * .5, pad * .5, W - pad, H - pad);
  }

  function drawUS(ctx, W, H, o){
    const r = rng(o.title + o.stops.map(s => s.id).join('-')), land = W > H;
    ctx.fillStyle = US.paper; ctx.fillRect(0, 0, W, H);
    const pad = Math.round(Math.min(W, H) * .04);
    // deckled postcard border
    ctx.strokeStyle = US.teal; ctx.lineWidth = Math.max(6, W * .007); ctx.setLineDash([W * .012, W * .006]); ctx.strokeRect(pad * .55, pad * .55, W - pad * 1.1, H - pad * 1.1); ctx.setLineDash([]);
    const art = land ? {x:pad, y:pad, w:W * .56 - pad, h:H - pad * 2} : {x:pad, y:pad, w:W - pad * 2, h:H * .44};
    ctx.save(); ctx.beginPath(); const rad = W * .02; ctx.moveTo(art.x + rad, art.y); ctx.arcTo(art.x + art.w, art.y, art.x + art.w, art.y + art.h, rad); ctx.arcTo(art.x + art.w, art.y + art.h, art.x, art.y + art.h, rad); ctx.arcTo(art.x, art.y + art.h, art.x, art.y, rad); ctx.arcTo(art.x, art.y, art.x + art.w, art.y, rad); ctx.clip();
    (US_SCENES[o.scene || theme('us', o.stops)] || midwest)(ctx, art.x, art.y, art.w, art.h, r);
    ghost(ctx, art.x + art.w * .07, art.y + art.h * .08, Math.min(art.w, art.h) * .1, 'rgba(246,237,210,.35)', 'rgba(29,57,64,.5)');
    // "Greetings from" over the picture
    const title = o.title || autoTitle('us', o.stops);
    ctx.fillStyle = '#fff8e6'; ctx.font = `italic 700 ${Math.round(W * (land ? .03 : .045))}px ${SERIF}`; ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 3;
    const fit = fitBlock(ctx, title.toUpperCase(), art.w * .88, Math.round(W * (land ? .062 : .09)), Math.round(W * (land ? .032 : .045)), land ? 3 : 2, n => `${n}px ${SLAB}`);
    const greet = Math.round(W * (land ? .028 : .04));
    let ly = art.y + art.h - pad * .9 - fit.lines.length * fit.size * 1.06;
    ctx.font = `italic 700 ${greet}px ${SERIF}`; ctx.fillText('Greetings from', art.x + art.w * .06, ly - greet * 1.35);
    ctx.font = `${fit.size}px ${SLAB}`;
    fit.lines.forEach(line => {
      ctx.lineWidth = Math.max(4, fit.size * .12); ctx.lineJoin = 'round'; ctx.strokeStyle = US.ink; ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.strokeText(line, art.x + art.w * .06, ly);
      ctx.fillStyle = US.mustard; ctx.fillText(line, art.x + art.w * .06, ly); ly += fit.size * 1.06; });
    ctx.restore();
    // the back of the postcard: stops
    const tx = land ? art.x + art.w + pad * 1.2 : pad * 1.6, tw = land ? W - tx - pad * 1.4 : W - pad * 3.2;
    let ty = land ? pad * 1.8 : art.y + art.h + pad * 1.1;
    ctx.textBaseline = 'top'; ctx.fillStyle = US.red; ctx.font = `700 ${Math.round(W * (land ? .02 : .026))}px ${SERIF}`;
    ctx.fillText('A HAUNTED ROAD TRIP', tx, ty); ty += W * (land ? .034 : .042);
    ctx.fillStyle = US.ink; ctx.font = `italic ${Math.round(W * (land ? .022 : .03))}px ${SERIF}`; ctx.fillText(o.subtitle || summary('us', o.stops), tx, ty); ty += W * (land ? .042 : .055);
    const fs = Math.round(W * (land ? .019 : .024)), room = Math.max(1, Math.floor((H - pad * 1.8 - W * .12 - ty) / (fs * 1.62))), maxRows = Math.min(land ? 7 : 8, room), rows = o.stops.slice(0, o.stops.length > maxRows ? maxRows - 1 : maxRows);
    if(o.lines){ ctx.fillStyle = US.ink; o.lines.forEach(t => { fitText(ctx, t, tw, Math.round(fs * 1.15), 10, n => `${n}px ${SERIF}`); ctx.fillText(t, tx, ty); ty += fs * 1.8; }); rows.length = 0; }
    rows.forEach((s, i) => {
      ctx.strokeStyle = 'rgba(29,57,64,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty + fs * 1.3); ctx.lineTo(tx + tw, ty + fs * 1.3); ctx.stroke();
      ctx.fillStyle = US.teal; ctx.font = `700 ${fs}px ${SERIF}`; ctx.fillText(`${i + 1}.`, tx, ty);
      ctx.fillStyle = US.ink; ctx.font = `${fs}px ${SERIF}`; let name = `${s.name}, ${s.city}`;
      while(ctx.measureText(name).width > tw - fs * 2 && name.length > 4) name = name.slice(0, -2).trimEnd() + '…';
      ctx.fillText(name, tx + fs * 1.8, ty); ty += fs * 1.62;
    });
    if(!o.lines && o.stops.length > rows.length){ ctx.fillStyle = US.ink; ctx.font = `italic ${fs}px ${SERIF}`; ctx.fillText(`and ${o.stops.length - rows.length} more stops`, tx + fs * 1.8, ty); }
    // postmark stamp with the ghost
    const sx = W - pad * 1.6 - W * .07, sy = H - pad * 1.6 - W * .07, sr = W * .06;
    ctx.strokeStyle = US.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, sr * .8, 0, Math.PI * 2); ctx.stroke();
    ghost(ctx, sx - sr * .35, sy - sr * .42, sr * .7, US.red, US.paper);
    ctx.fillStyle = US.ink; ctx.font = `700 ${Math.round(W * (land ? .018 : .022))}px ${SERIF}`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('usghostplanner.com', sx - sr - W * .02, sy + W * .008); ctx.textAlign = 'left';
    grain(ctx, W, H, r, .045);
  }

  function draw(o){
    const W = o.width || 1080, H = o.height || 1350;
    const canvas = o.canvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const stops = (o.stops || []).filter(Boolean);
    (o.site === 'us' ? drawUS : drawUK)(ctx, W, H, {title:String(o.title || '').slice(0, 60), subtitle:o.subtitle, lines:o.lines, scene:o.scene, stops:stops.length ? stops : [{id:0, name:'Your first haunt', city:'', region:o.site === 'us' ? 'Pennsylvania' : 'England'}]});
    if(canvas.style){ canvas.style.width = '100%'; canvas.style.height = 'auto'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Poster for ${o.title || 'a haunted road trip'} with ${stops.length} stops`); }
    return canvas;
  }
  const api = {draw, theme, ready, FONTS};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.GP_CARDS = api;
})(typeof window !== 'undefined' ? window : globalThis);
