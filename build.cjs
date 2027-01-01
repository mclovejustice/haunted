// Builds every page except the main app. Run: node build.cjs (Netlify runs it on every update)
// Places come from LOCATIONS in index.html, articles from articles.js, equipment guides from equipment-guides.html. Do not edit the built pages by hand:
// locations/, articles/, equipment/, haunted-places-map/, route-planner/, contact/, privacy/, thanks/, credits.html, 404.html, sitemap.xml
const fs = require('node:fs');
const path = require('node:path');
const { ARTICLES } = require('./articles.js');
const FEATURE = require('./feature.cjs');
const STORIES = require('./stories.js'); // full stories by place id
const app = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const data = app.slice(app.indexOf('const LOCATIONS = ['), app.indexOf('// Saved lists may still hold'));
const { LOCATIONS, placePath, entryCost, REPEATS:REPEATS_FOR_LINKS } = new Function(data + '; return { LOCATIONS, placePath, entryCost, REPEATS };')();

const SITE = 'https://ghostplanner.app', GA = 'G-8Q3GDTXMWE';

// ── accounts: the public Supabase address and publishable key come from Netlify's environment variables ──
// SUPABASE_URL = https://<ref>.supabase.co, SUPABASE_PUBLISHABLE_KEY = sb_publishable_... Never a secret or service role key.
// Without them the site builds as before and works for guests only.
const SB_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), SB_KEY = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
if(SB_KEY && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(SB_KEY)) throw new Error('SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_...). Never put a secret or service role key in a website.');
if(SB_URL && !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(SB_URL)) throw new Error('SUPABASE_URL must look like https://<project ref>.supabase.co');
const ACCOUNTS = !!(SB_URL && SB_KEY);
fs.writeFileSync(path.join(__dirname, 'gp-config.js'), `// Written by build.cjs from Netlify's environment. Public values only.\nwindow.GP_CONFIG=${JSON.stringify({site:'uk', root:'/', url:ACCOUNTS ? SB_URL : null, key:ACCOUNTS ? SB_KEY : null})};\n`);
const ACCOUNT_HEAD = '<script src="/gp-config.js"></script>\n<script src="/gp-store.js"></script>\n<link rel="stylesheet" href="/gp-account.css">\n';
const urls = ['/'], lastmod = new Map();
const N = LOCATIONS.length;

const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dots = t => String(t || '').replace(/ · /g, '. ');
function short(t, max = 155){
  if(t.length <= max) return t;
  return t.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,.;:—\s-]+$/, '') + '…';
}
const wipe = f => fs.rmSync(path.join(__dirname, f), {recursive:true, force:true});
function write(url, html){ // '/contact/' becomes contact/index.html, '/404.html' stays a file
  const file = path.join(__dirname, url.endsWith('/') ? url + 'index.html' : url);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, html);
}

// ── parts every page shares ──
const REGIONS = ['England','Scotland','Wales','Northern Ireland','Ireland'];
const TYPES = {Castle:['Haunted castles','castles'], House:['Haunted houses','houses'], 'Inn / Pub':['Haunted pubs and inns','pubs-and-inns'], Church:['Haunted churches and abbeys','churches-and-abbeys'], Prison:['Haunted prisons','prisons'], Hospital:['Haunted hospitals and asylums','hospitals-and-asylums'], Woodland:['Haunted woods and hills','woods-and-hills'], Other:['Haunted theatres, stations, museums and more','theatres-stations-and-museums']};
const regionUrl = r => `/locations/region/${slug(r)}/`, typeUrl = t => `/locations/type/${TYPES[t][1]}/`, cityUrl = c => `/locations/city/${slug(c)}/`;
const crumbList = list => ({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:list.map(([name, url], i) => ({'@type':'ListItem',position:i + 1,name,item:SITE + url}))});
const crumbs = list => `<p class="crumbs">${list.slice(0, -1).map(([n, u]) => `<a href="${u}">${e(n)}</a>`).join(' / ')} / ${e(list[list.length - 1][0])}</p>`;
// Link previews: Facebook and LinkedIn want JPEG or PNG, so place pages use a JPEG copy of the poster when there is one
const OG_SIZE = {'/og-image.png':[1200, 630]};
const ogImage = l => fs.existsSync(path.join(__dirname, `images/og/places/${l.id}.jpg`)) ? `/images/og/places/${l.id}.jpg` : poster(l);
function page({title, description, url, image = '/og-image.png', imageAlt, schema = [], type = 'website', noindex, active = '', green, extraHead = ''}, body){
  const size = OG_SIZE[image] || (image.startsWith('/images/og/places/') || image.startsWith('/images/posters/') ? [600, 400] : null);
  if(!noindex) urls.push(url);
  const nav = [['/locations/','Directory'],['/haunted-places-map/','Map'],['/route-planner/','Route planner',1],['/equipment/','Equipment',1],['/articles/','Articles'],['/#journal','My journal',1]];
  write(url, `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${e(title)}</title>
<meta name="description" content="${e(short(description))}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${url}">`}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Ghost Planner">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(short(description))}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${SITE}${image}">
${size ? `<meta property="og:image:width" content="${size[0]}">\n<meta property="og:image:height" content="${size[1]}">\n` : ''}<meta property="og:image:alt" content="${e(imageAlt || title)}">
<meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/cabin-700.woff2" as="font" type="font/woff2" crossorigin>
${extraHead}<link rel="stylesheet" href="/pages.css">
${ACCOUNT_HEAD}
${schema.map(s => `<script type="application/ld+json">${json(s)}</script>\n`).join('')}<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA}');</script>
</head>
<body${green ? ' class="page-green"' : ''}>
<header class="site-head">
  <a class="site-logo" href="/">GhostPlanner</a>
  <nav class="site-nav" aria-label="Main">${nav.map(([u, n, opt]) => `<a class="nav-link${opt ? ' opt' : ''}${n === active ? ' active' : ''}" href="${u}">${n}</a>`).join('')}</nav>
  <span class="gp-acct-slot"></span>
</header>
${body}
<a class="home-btn" href="/" aria-label="Home"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 11.500 12 4l9 7.500M5.500 9.800V20h13V9.800M10 20v-5.500h4V20"/></svg></a>
<footer class="site-foot">
  <p><a href="/locations/">All ${N} places</a><a href="/haunted-places-map/">Map</a><a href="/route-planner/">Route planner</a><a href="/articles/">Articles</a><a href="/equipment/">Equipment guides</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a><a href="/credits.html">Artwork credits</a></p>
  <p>For research and entertainment. Always respect private property. Some places need a waiver.</p>
</footer>
<script src="/gp-account.js" defer></script>
</body>
</html>
`);
}

// ── places ──
// A place with a full story has "story":true in LOCATIONS and an entry in stories.js. The two must match.
for(const id in STORIES){
  const l = LOCATIONS.find(x => x.id === +id), s = STORIES[id];
  if(!l) throw new Error(`stories.js has a story for place ${id}, which does not exist or is a hidden repeat`);
  if(!l.story) throw new Error(`${l.name} (${id}) has a story in stories.js but no "story":true in LOCATIONS`);
  if(![s.history, s.ghosts, s.sources].every(x => Array.isArray(x) && x.length)) throw new Error(`The story for ${l.name} (${id}) needs history, ghosts and sources`);
  if(!s.sources.every(x => x.length === 2 && x[0] && /^https?:\/\//.test(x[1]))) throw new Error(`A source for ${l.name} (${id}) is not ["Name", "link"]`);
}
for(const l of LOCATIONS) if(l.story && !STORIES[l.id]) throw new Error(`${l.name} (${l.id}) has "story":true but nothing in stories.js`);
const paras = list => list.map(t => `<p>${e(t)}</p>`).join('\n');
const sourceLine = s => `<p class="fine sources">Sources: ${[...s.sources, ...(s.wiki ? [['Wikipedia', `https://en.wikipedia.org/wiki/${encodeURIComponent(s.wiki.replace(/ /g, '_'))}`]] : [])].map(([n, u]) => `<a href="${e(u)}" rel="noopener">${e(n)}</a>`).join('; ')}.</p>
<p class="fine">Spotted a mistake? <a href="/contact/">Tell us</a>.</p>`;
const story = s => `<h2>The history</h2>
${paras(s.history)}
<h2>The ghost stories</h2>
${paras(s.ghosts)}
${s.truth ? `<h2>What we know for sure</h2>\n<p>${e(s.truth)}</p>` : ''}`;

const paths = new Map();
for(const l of LOCATIONS){
  const p = placePath(l);
  if(paths.has(p)) throw new Error(`Two places share the address ${p}: ${paths.get(p).id} and ${l.id}`);
  paths.set(p, l);
}
const group = key => LOCATIONS.reduce((m, l) => m.set(l[key], [...(m.get(l[key]) || []), l]), new Map());
const byRegion = group('region'), byType = group('type'), byCity = group('city');
const cities = [...byCity].filter(([, list]) => list.length >= 5).map(([c]) => c).sort();
const byScare = list => [...list].sort((a, b) => b.scare - a.scare || b.rating - a.rating || a.name.localeCompare(b.name));
const inCity = l => byCity.get(l.city).length >= 5;
const poster = l => `/images/posters/${l.id}.webp`;
// the real photo leads; the poster is only shown (by pages.css) when there is no photo or it fails to load
const shot = l => l.img ? `<span class="shot"><img src="${e(encodeURI(l.img))}" width="600" height="400" loading="lazy" referrerpolicy="no-referrer" alt="${e(l.name)}" onerror="this.parentNode.classList.add('one');this.remove()"><img class="small" src="${poster(l)}" width="600" height="400" loading="lazy" alt=""></span>` : `<span class="shot one"><img class="small" src="${poster(l)}" width="600" height="400" loading="lazy" alt="${e(l.name)}, drawn as a poster"></span>`;
const card = l => `<a class="p-card" href="${placePath(l)}">${shot(l)}<b>${e(l.name)}</b><span>${e(l.city)}</span><i>${e(short(l.desc, 110))}</i></a>`;
function miles(a, b){
  const r = Math.PI / 180, x = Math.sin((b.lat-a.lat)*r/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;
  return 7918 * Math.asin(Math.sqrt(x));
}
const SCARE = ['', 'mild', 'unsettling', 'frightening', 'terrifying', 'extreme'];
const A_TYPE = {Castle:'Castle', House:'House', 'Inn / Pub':'Inn or pub', Church:'Church or abbey', Prison:'Prison', Hospital:'Hospital or asylum', Woodland:'Woodland or hill'};
const KIT = {House:['spiritbox','evp','emf'], Castle:['fullspectrum','emf','evp'], Prison:['evp','emf','spiritbox'], Church:['evp','fullspectrum','emf'], Hospital:['emf','spiritbox','evp'], Woodland:['thermal','fullspectrum','evp'], 'Inn / Pub':['spiritbox','evp','emf'], Other:['emf','evp','spiritbox']};
const KIT_URL = {spiritbox:'spirit-boxes', evp:'evp-recorders', emf:'emf-meters', fullspectrum:'full-spectrum-cameras', thermal:'thermal-cameras'};
const KIT_NAME = {spiritbox:'Spirit box', evp:'EVP recorder', emf:'EMF meter', fullspectrum:'Full spectrum camera', thermal:'Thermal camera'};

// Articles: link the first mention of each place to its page
const ALSO = {8:['Skirrid Inn'], 67:['Whitby Abbey'], 13:['Borley Rectory']};
const mentions = new Map(); // place id -> articles that name it
const names = LOCATIONS.flatMap(l => [l.name.replace(/ \(.*/, ''), ...(ALSO[l.id] || [])].map(n => [n.replace(/^The /, ''), l]))
  .filter(([n]) => /\s/.test(n) && n.length > 8).sort((a, b) => b[0].length - a[0].length);
function linkPlaces(a){
  const done = new Set();
  let html = a.body.replace(/<div class="art-location-card" onclick="window\.location\.href='\/\?location=(\d+)'">([\s\S]*?)\n<\/div>/g, (m, id, inner) => {
    const l = LOCATIONS.find(x => x.id === +id);
    if(!l) throw new Error(`Article ${a.slug} links to place ${id}, which does not exist`);
    done.add(l.id);
    return `<a class="art-location-card" href="${placePath(l)}">${inner.replace(/<(\/?)div/g, '<$1span').replace('View in directory', 'See the full page')}\n</a>`;
  });
  html = html.replace(/<a href="\/">/g, '<a href="/#directory">');
  for(const [n, l] of names){
    if(!html.includes(n)) continue;
    if(!mentions.has(l.id)) mentions.set(l.id, new Set());
    mentions.get(l.id).add(a);
    if(done.has(l.id)) continue;
    const re = new RegExp(`(?<![\\w-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`);
    let hit = false;
    for(const tags of [/<(p|li|td)>([\s\S]*?)<\/\1>/g, /<(h2|h3)>([\s\S]*?)<\/\1>/g]) html = html.replace(tags, (m, tag, inner) => {
      if(hit) return m;
      // only plain text between tags, never inside another link
      const parts = inner.split(/(<a [\s\S]*?<\/a>|<[^>]+>)/);
      const i = parts.findIndex((p, i) => i % 2 === 0 && re.test(p));
      if(i < 0) return m;
      hit = true;
      parts[i] = parts[i].replace(re, name => `<a href="${placePath(l)}">${name}</a>`);
      return `<${tag}>${parts.join('')}</${tag}>`;
    });
    if(hit) done.add(l.id);
  }
  return html;
}
// features: reported long reads from features/, drawn with each place's own poster
FEATURE.load(ARTICLES);
const FH = {e, contact:'/contact/', link:placePath, visit:l => dots(l.priceNote || l.price || 'Check opening times before you go') + '.',
  place:id => { const l = LOCATIONS.find(x => x.id === id); if(!l) throw new Error(`A feature names place ${id}, which does not exist`); return l; },
  story:id => STORIES[id], picture:(l, {small}) => `<img src="${poster(l)}" width="600" height="400" loading="lazy" alt="${small ? '' : e(`${l.name}, drawn as a vintage travel poster`)}">`};
for(const a of ARTICLES.filter(a => a.feature)) a.body = FEATURE.render(a, FH);
const bodies = new Map(ARTICLES.map(a => [a.slug, linkPlaces(a)]));

wipe('locations');
for(const l of LOCATIONS){
  const url = placePath(l), note = (l.priceNote || '').toLowerCase(), price = (l.price || '').toLowerCase();
  const home = /private residence|permission required/.test(note + price), gone = /demolish|no longer/.test(note);
  const access = gone ? 'The building has gone, only the site is left' : home ? 'Private. Do not turn up without permission' : ({free:'Free to visit', mixed:'Free to enter, some parts cost', paid:'Admission or booking needed', ask:'Not open day to day. Check before you go'})[entryCost(l)];
  const trail = [['Home','/'],['Haunted places','/locations/'],[l.region, regionUrl(l.region)],[l.name, url]];
    const near = LOCATIONS.filter(x => x !== l).map(x => ({x, d:miles(l, x)})).sort((a, b) => a.d - b.d).slice(0, 6);
  const read = [...(mentions.get(l.id) || [])].slice(0, 5);
  const place = {'@context':'https://schema.org','@type':'Place',name:l.name,description:l.desc,url:SITE + url,image:SITE + poster(l),address:{'@type':'PostalAddress',addressLocality:l.city,addressRegion:l.region,addressCountry:l.region === 'Ireland' ? 'IE' : 'GB'},geo:{'@type':'GeoCoordinates',latitude:l.lat,longitude:l.lng}};
  const q = encodeURIComponent(l.name), city = l.name.includes(l.city) ? '' : `, ${l.city}`;
  page({title:home || gone ? `${l.name}${city}: the haunting | Ghost Planner` : `${l.name}${city}: ghosts and ghost hunts | Ghost Planner`, description:l.desc, url, image:ogImage(l), imageAlt:`${l.name}, drawn as a vintage travel poster`, schema:[place, crumbList(trail)], active:'Directory'}, `<main class="page">
${crumbs(trail)}
<h1>${e(l.name)}</h1>
<p class="place-sub">${inCity(l) ? `<a href="${cityUrl(l.city)}">${e(l.city)}</a>` : e(l.city)}, <a href="${regionUrl(l.region)}">${e(l.region)}</a></p>
<button class="share-btn" data-share="${url}" data-title="${e(l.name)}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.700 10.600l6.600-4.100M8.700 13.400l6.600 4.100"/></svg><span>Share</span></button>
<div class="pics${l.img ? '' : ' one'}">${l.img ? `<img src="${e(encodeURI(l.img))}" referrerpolicy="no-referrer" alt="${e(l.name)}" onerror="this.parentNode.classList.add('one');this.remove()">` : ''}<img src="${poster(l)}" alt="${e(l.name)}, drawn as a poster"></div>
<div class="place">
<div>
<h2>The story${l.story ? ' in short' : ''}</h2>
<p>${e(l.desc)}</p>
${l.story ? story(STORIES[l.id]) : l.summary ? `<h2>What people report</h2>\n<p>${e(l.summary)}</p>` : ''}
${l.tags.length ? `<ul class="seen">${l.tags.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${l.story ? sourceLine(STORIES[l.id]) : l.source ? `<p class="fine">Sources: ${e(l.source)}</p>` : ''}
${l.testimonies.length ? `<h2>In their words</h2>\n<p class="fine">Accounts collected by Ghost Planner from published sources, not visitor reviews.</p>\n${l.testimonies.map(t => `<blockquote>${e(t.text)}<footer>${e(t.author)}${t.source ? `, ${e(t.source)}` : ''}</footer></blockquote>`).join('\n')}` : ''}
${gone || home ? '' : `<h2>What to bring</h2>
<p>For a place like this: ${KIT[l.type].map(k => `<a href="/equipment/${KIT_URL[k]}/">${KIT_NAME[k]}</a>`).join(', ')}.</p>`}
${read.length ? `<h2>Read more</h2>\n<ul class="plain-list">${read.map(a => `<li><a href="/articles/${a.slug}/">${e(a.title)}</a></li>`).join('')}</ul>` : ''}
</div>
<aside class="visit">
<h2>${home ? 'Please don\'t visit' : gone ? 'What is left' : 'Plan your visit'}</h2>
<dl>
<dt>Access</dt><dd>${access}</dd>
${l.price && !home && !gone ? `<dt>Price</dt><dd>${e(l.price)}</dd>` : ''}
${l.priceNote ? `<dt>Good to know</dt><dd>${e(dots(l.priceNote))}</dd>` : ''}
${A_TYPE[l.type] ? `<dt>Type</dt><dd><a href="${typeUrl(l.type)}">${A_TYPE[l.type]}</a></dd>` : ''}
<dt>Scare level</dt><dd>${l.scare} of 5 (${SCARE[l.scare]})</dd>
</dl>
${home || gone ? '' : `<p class="links">${[l.bookingUrl && `<a href="${e(l.bookingUrl)}" rel="noopener">Official website</a>`, l.mapsUrl && `<a href="${e(l.mapsUrl)}" rel="noopener">Directions on Google Maps</a>`, `<a href="https://www.hauntedhappenings.co.uk/?s=${q}" rel="noopener">Ghost hunts with Haunted Happenings</a>`, `<a href="https://www.hauntedrooms.co.uk/ghost-hunts?search=${q}" rel="noopener">Ghost hunts with Haunted Rooms</a>`].filter(Boolean).join('<br>')}</p>
<a class="btn" href="/#plan=${l.id}">Add to my route</a>`}
${home ? '' : `<a class="btn btn-navy" href="#experiences">Been there? Leave a ghost review</a>`}
<div class="gp-place-tools" data-venue="${l.id}"></div>
</aside>
</div>
<section class="gp-exp" id="experiences" data-venue="${l.id}" data-name="${e(l.name)}"></section>
<h2>Haunted places nearby</h2>
<div class="poster-grid">${near.map(({x, d}) => card(x).replace(/<i>.*?<\/i>/, `<i>${d < 1 ? 'Under a mile away' : `About ${Math.round(d)} ${Math.round(d) === 1 ? 'mile' : 'miles'} away`}</i>`)).join('\n')}</div>
</main>
<script>window.GP_VENUES=${json({[l.id]:{id:l.id, name:l.name, city:l.city, region:l.region, lat:l.lat, lng:l.lng, type:l.type, scare:l.scare}})};</script>
<script src="/share.js"></script>`);
}

// ── lists: by region, type and city ──
const top3 = list => byScare(list).slice(0, 3).map(l => l.name).join(', ');
const others = skip => `<h2>Keep looking</h2><div class="browse">${[...REGIONS.map(r => [r, regionUrl(r)]), ...Object.keys(TYPES).map(t => [TYPES[t][0], typeUrl(t)]), ...cities.map(c => [c, cityUrl(c)])].filter(x => x[1] !== skip).map(([n, u]) => `<a href="${u}">${e(n)}</a>`).join('')}</div>`;
function listPage(url, title, h1, intro, list){
  const trail = [['Home','/'],['Haunted places','/locations/'],[h1, url]], sorted = byScare(list);
  page({title, description:`${intro} Including ${top3(list)}. With prices, maps and nearby ghost hunts.`, url, active:'Directory', green:true,
    schema:[crumbList(trail), {'@context':'https://schema.org','@type':'ItemList',name:h1,numberOfItems:list.length,itemListElement:sorted.map((l, i) => ({'@type':'ListItem',position:i + 1,name:l.name,url:SITE + placePath(l)}))}]},
    `<main class="page">\n${crumbs(trail)}\n<h1>${e(h1)}</h1>\n<p class="place-sub">${e(intro)} The scariest come first.</p>\n<div class="poster-grid">${sorted.map(card).join('\n')}</div>\n${others(url).replace(/<a /g, '<a style="color:inherit" ')}\n</main>`);
}
for(const r of REGIONS){ const list = byRegion.get(r); listPage(regionUrl(r), `${list.length} Haunted Places in ${r} | Ghost Planner`, `Haunted ${r}`, `${list.length} haunted places in ${r}.`, list); }
for(const t in TYPES){ const list = byType.get(t), [n] = TYPES[t]; listPage(typeUrl(t), `${list.length} ${n} in the UK and Ireland | Ghost Planner`.replace('Haunted theatres, stations, museums and more', 'Haunted Theatres, Stations and Museums'), n, `${list.length} ${n.toLowerCase()} in the UK and Ireland.`, list); }
for(const c of cities){ const list = byCity.get(c); listPage(cityUrl(c), `${list.length} Haunted Places in ${c} | Ghost Planner`, `Haunted ${c}`, `${list.length} haunted places in ${c}.`, list); }
const az = list => [...list].sort((a, b) => a.name.replace(/^The /, '').localeCompare(b.name.replace(/^The /, '')));
page({title:`${N} Haunted Places in the UK and Ireland | Ghost Planner`, description:`Every haunted place on Ghost Planner: ${N} castles, pubs, prisons, hospitals and houses across England, Scotland, Wales, Northern Ireland and Ireland.`, url:'/locations/', active:'Directory', schema:[crumbList([['Home','/'],['Haunted places','/locations/']])]},
  `<main class="page">\n<h1>Every haunted place</h1>\n<p class="place-sub">${N} places in the UK and Ireland. <a href="/#directory">Search and filter them</a> or <a href="/haunted-places-map/">see them on the map</a>.</p>
<h2>By type</h2><div class="browse">${Object.keys(TYPES).map(t => `<a href="${typeUrl(t)}">${e(TYPES[t][0])}</a>`).join('')}</div>
<h2>By city</h2><div class="browse">${cities.map(c => `<a href="${cityUrl(c)}">${e(c)}</a>`).join('')}</div>
${REGIONS.map(r => `<h2 id="${slug(r)}"><a href="${regionUrl(r)}">${e(r)}</a></h2>\n<ul class="a-z">${az(byRegion.get(r)).map(l => `<li><a href="${placePath(l)}">${e(l.name)}</a>, ${e(l.city)}</li>`).join('\n')}</ul>`).join('\n')}
</main>`);

// ── articles ──
const CATS = {listicle:'Best of lists', transactional:'Plan a visit', beginner:'Beginners', geo:'By region', seasonal:'Seasonal', history:'History and cases', niche:'Ghost hunting', topical:'Deep dives'};
const bySlug = new Map(ARTICLES.map(a => [a.slug, a]));
wipe('articles');
for(const a of ARTICLES){
  const url = `/articles/${a.slug}/`, related = a.related.map(s => bySlug.get(s)).filter(Boolean);
  if(a.feature){
    const hero = FH.place(a.hero), mins = Math.max(3, Math.round(FEATURE.words(bodies.get(a.slug)) / 230)), day = new Date(a.updated + 'T12:00:00Z').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
    lastmod.set(url, a.updated);
    page({title:a.seoTitle, description:a.seoDesc, url, type:'article', active:'Articles', image:ogImage(hero), imageAlt:`${hero.name}, drawn as a vintage travel poster`, schema:[
      {'@context':'https://schema.org','@type':'Article',headline:a.title,description:a.seoDesc,mainEntityOfPage:SITE + url,image:[SITE + poster(hero)],dateModified:a.updated,author:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'},publisher:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'}},
      ...(a.cases.length ? [{'@context':'https://schema.org','@type':'ItemList',numberOfItems:a.cases.length,itemListElement:a.cases.map((c, i) => ({'@type':'ListItem',position:i + 1,name:FH.place(c.id).name,url:SITE + placePath(FH.place(c.id))}))}] : []),
      crumbList([['Home','/'],['Articles','/articles/'],[a.title, url]])]},
  `<main class="article-page active ft">
<header class="ft-hero"><img src="${poster(hero)}" width="600" height="400" alt="${e(hero.name)}, drawn as a vintage travel poster" fetchpriority="high"><div class="ft-title"><p class="crumbs"><a href="/">Home</a> / <a href="/articles/">Articles</a></p><p class="ft-kicker">${e(a.kicker)}</p><h1>${e(a.title)}</h1><p class="ft-stand">${e(a.desc)}</p><p class="ft-by">Updated ${day}. ${mins} minute read</p></div></header>
<div class="art-body">${bodies.get(a.slug)}</div>
${related.length ? `<div class="art-related"><h2 class="art-related-title">Read next</h2><div class="art-related-links">${related.map(r => `<a class="art-related-link" href="/articles/${r.slug}/">${e(r.title)}</a>`).join('')}</div></div>` : ''}
</main>`);
    continue;
  }
  page({title:a.seoTitle, description:a.seoDesc, url, type:'article', active:'Articles', schema:[{'@context':'https://schema.org','@type':'Article',headline:a.title,description:a.seoDesc,mainEntityOfPage:SITE + url,image:SITE + '/og-image.png',author:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'},publisher:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'}}, crumbList([['Home','/'],['Articles','/articles/'],[a.title, url]])]},
  `<main class="article-page active">
<p class="crumbs"><a href="/">Home</a> / <a href="/articles/">Articles</a></p>
<div class="art-hero"><h1 class="art-hero-title">${e(a.title)}</h1><p class="art-hero-desc">${e(a.desc)}</p></div>
<div class="art-body">${bodies.get(a.slug)}</div>
${related.length ? `<div class="art-related"><h2 class="art-related-title">Read next</h2><div class="art-related-links">${related.map(r => `<a class="art-related-link" href="/articles/${r.slug}/">${e(r.title)}</a>`).join('')}</div></div>` : ''}
</main>`);
}
page({title:'Ghost Hunting and Haunted Places Guides | Ghost Planner', description:`${ARTICLES.length} guides to haunted places, ghost hunting and paranormal investigation in the UK.`, url:'/articles/', active:'Articles'},
`<div class="articles-hero"><h1 class="articles-hero-title">Ghost hunting guides</h1><p class="articles-hero-sub">${ARTICLES.length} guides to Britain's haunted places, how to investigate them, and what you need to plan a ghost hunt.</p></div>
<div class="filter-bar"><div class="filter-bar-inner"><button class="ftab active" data-cat="all">All articles</button>${Object.keys(CATS).filter(c => ARTICLES.some(a => a.cat === c)).map(c => `<button class="ftab" data-cat="${c}">${CATS[c]}</button>`).join('')}</div></div>
<main class="articles-wrap"><div class="articles-grid">${ARTICLES.map(a => `<a class="art-card" data-cat="${a.cat}" href="/articles/${a.slug}/"><h2 class="art-card-title">${e(a.title)}</h2><p class="art-card-desc">${e(a.desc)}</p><div class="art-card-meta">${CATS[a.cat]}, ${a.readTime} read</div></a>`).join('\n')}</div></main>
<script>
// Old links looked like /articles/#the-article
const old = location.hash.slice(1);
if(old && document.querySelector('.art-card[href="/articles/' + CSS.escape(old) + '/"]')) location.replace('/articles/' + old + '/');
document.querySelectorAll('.ftab').forEach(tab => tab.onclick = () => {
  document.querySelectorAll('.ftab').forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.art-card').forEach(c => c.hidden = tab.dataset.cat !== 'all' && c.dataset.cat !== tab.dataset.cat);
});
</script>`);

// ── equipment guides ──
const guides = [...fs.readFileSync(path.join(__dirname, 'equipment-guides.html'), 'utf8').matchAll(/<guide id="(\w+)" slug="([^"]+)" title="([^"]+)" description="([^"]+)">\n<card>\n([\s\S]*?)\n<\/card>([\s\S]*?)\n<\/guide>/g)]
  .map(m => ({id:m[1], slug:m[2], title:m[3], description:m[4], card:m[5], body:m[6], name:m[5].match(/card-name">(.*?)</)[1]}));
if(!guides.length) throw new Error('No equipment guides found');
const guideCard = g => `<a class="equip-nav-card" href="/equipment/${g.slug}/">\n${g.card.replace(/<(\/?)div/g, '<$1span').replace(/class="equip-nav-card-(name|desc)"/g, 'style="display:block" $&')}\n</a>`;
const usedFor = g => Object.keys(KIT).filter(t => KIT[t].includes(g.id));
wipe('equipment');
guides.forEach((g, i) => {
  const url = `/equipment/${g.slug}/`, trail = [['Home','/'],['Equipment','/equipment/'],[g.name, url]], types = usedFor(g).filter(t => t !== 'Other');
  const next = [1, 2, 3].map(n => guides[(i + n) % guides.length]);
  page({title:g.title, description:g.description, url, type:'article', active:'Equipment', schema:[{'@context':'https://schema.org','@type':'Article',headline:g.title.replace(' | Ghost Planner', ''),description:g.description,mainEntityOfPage:SITE + url,image:SITE + '/og-image.png',author:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'},publisher:{'@type':'Organization',name:'Ghost Planner',url:SITE + '/'}}, crumbList(trail)]},
  `<main class="guide">\n${crumbs(trail)}\n${g.body}
${types.length ? `<h2 class="article-section-title">Where to use it</h2><div class="browse">${types.map(t => `<a href="${typeUrl(t)}">${e(TYPES[t][0])}</a>`).join('')}</div>` : ''}
<h2 class="article-section-title" style="margin-top:44px">More kit</h2><div class="browse">${next.map(n => `<a href="/equipment/${n.slug}/">${n.name}</a>`).join('')}<a href="/equipment/">All ${guides.length} guides</a></div>
</main>`);
});
page({title:'Ghost Hunting Equipment Guides | Ghost Planner', description:`What ghost hunting kit costs, how to use it and what it can really tell you. ${guides.length} guides, from EMF meters to dowsing rods.`, url:'/equipment/', active:'Equipment', schema:[crumbList([['Home','/'],['Equipment','/equipment/']]), {'@context':'https://schema.org','@type':'ItemList',name:'Ghost hunting equipment guides',numberOfItems:guides.length,itemListElement:guides.map((g, i) => ({'@type':'ListItem',position:i + 1,name:g.name,url:`${SITE}/equipment/${g.slug}/`}))}]},
`<div class="articles-hero"><h1 class="articles-hero-title">Ghost hunting equipment</h1><p class="articles-hero-sub">Straight answers on every piece of kit: what it costs, how to use it and what it can really tell you.</p></div>
<main class="articles-wrap"><div class="equip-cards-grid" style="margin-top:0">${guides.map(guideCard).join('\n')}</div></main>`);

// ── map page ──
const pins = LOCATIONS.map(l => [l.name, l.city, l.lat, l.lng, l.scare, l.type, placePath(l)]);
page({title:'Haunted Places Map of the UK and Ireland | Ghost Planner', description:`An interactive map of ${N} haunted places in the UK and Ireland. Find castles, pubs, prisons and houses near you, and see how scary each one is.`, url:'/haunted-places-map/', active:'Map', schema:[crumbList([['Home','/'],['Haunted places map','/haunted-places-map/']])],
  extraHead:'<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">\n'},
`<main class="page"><h1>Haunted places map</h1>
<p class="place-sub">${N} haunted places in the UK and Ireland. Press a number to see what is there. The higher the number, the scarier the place.</p>
<div class="map-bar"><label>Show<select id="kind"><option value="">Every kind of place</option>${Object.keys(TYPES).map(t => `<option value="${e(t)}">${e(TYPES[t][0])}</option>`).join('')}</select></label><button class="btn btn-navy" id="here" style="padding:15px 20px;font-size:18px">Show places near me</button><span id="said" role="status"></span></div>
<div class="big-map" id="map"><noscript>The map needs JavaScript. <a href="/locations/">See the full list instead</a>.</noscript></div>
<p><a href="/#directory">Search by name, price or scare level</a> or <a href="/route-planner/">plan a route</a>.</p>
<h2>By region</h2><div class="browse">${REGIONS.map(r => `<a href="${regionUrl(r)}">${e(r)} (${byRegion.get(r).length})</a>`).join('')}</div>
<h2>By city</h2><div class="browse">${cities.map(c => `<a href="${cityUrl(c)}">${e(c)} (${byCity.get(c).length})</a>`).join('')}</div>
<h2>The scariest places on the map</h2><div class="poster-grid">${byScare(LOCATIONS.filter(l => !/private/i.test(`${l.price} ${l.priceNote}`))).slice(0, 6).map(card).join('\n')}</div></main>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
const PLACES = ${json(pins)};
const COLOURS = ['#5b6675','#2f6b56','#3d7a8c','#e8b04a','#a8331f','#15283b'], INK = ['#fff','#fff','#fff','#15283b','#fff','#fff'];
const safe = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const map = L.map('map').setView([54.5, -4], innerWidth < 700 ? 5 : 6), layer = L.layerGroup().addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
function show(kind){
  layer.clearLayers();
  PLACES.filter(p => !kind || p[5] === kind).forEach(([name, city, lat, lng, scare, type, path]) =>
    L.marker([lat, lng], {title:name, icon:L.divIcon({className:'', iconSize:[28, 28], html:'<span class="pin" style="background:' + COLOURS[scare] + ';color:' + INK[scare] + '">' + scare + '</span>'})})
      .bindPopup('<b>' + safe(name) + '</b>' + safe(city) + '<br><a href="' + path + '">Read the story</a>').addTo(layer));
}
show('');
document.getElementById('kind').onchange = event => show(event.target.value);
document.getElementById('here').onclick = () => {
  const said = document.getElementById('said');
  if(!navigator.geolocation){ said.textContent = 'Your browser cannot share its location.'; return; }
  said.textContent = 'Looking…';
  navigator.geolocation.getCurrentPosition(p => { said.textContent = ''; map.setView([p.coords.latitude, p.coords.longitude], 10); }, () => { said.textContent = 'Location is switched off. Zoom in on the map instead.'; });
};
</script>`);

// ── route planner page ──
const TRIPS = [ // place ids, in order
  ['A weekend from Devon to Edinburgh', 'The long one. A White Lady, a hanging beam, a Gothic abbey and a piper who never came back.', [9, 8, 67, 2]],
  ['An evening in old York', 'All within a short walk of each other.', [44, 154, 62]],
  ['Edinburgh after dark', 'Underground streets, vaults and the kirkyard.', [88, 125, 66, 2]],
  ['London ghosts', 'From the Tower to a haunted hotel and a cemetery on a hill.', [5, 50, 107, 103]],
];
const tripStops = TRIPS.map(([, , ids]) => ids.map(id => { const l = LOCATIONS.find(x => x.id === id); if(!l) throw new Error('Route planner page: no place ' + id); return l; }));
page({title:'Haunted Road Trip Planner: Build and Share a Route | Ghost Planner', description:`Plan a haunted road trip across the UK and Ireland. Pick from ${N} places, see the real drive between them, and share the route with friends. Free, no sign-up.`, url:'/route-planner/', active:'Route planner', image:ogImage(tripStops[0][0]), schema:[crumbList([['Home','/'],['Route planner','/route-planner/']])],
  extraHead:`<script>
// A shared route (/route-planner/?stops=9-8-67) opens in the planner
const q = new URLSearchParams(location.search), stops = q.get('stops'), t = (q.get('t') || '').slice(0, 60);
if(/^[\\d-]+$/.test(stops || '')) location.replace('/?route=' + stops + (t ? '&t=' + encodeURIComponent(t) : ''));
</script>
`},
`<main class="page"><h1>Haunted road trip planner</h1>
<p class="place-sub">Pick your haunts, see how long the drive is, and send the route to whoever is brave enough to come.</p>
<p class="btns"><a class="btn" href="/#route">Open my route</a><a class="btn btn-navy" href="/#directory">Find places to add</a></p>
<h2>How it works</h2>
<ol class="steps"><li>Press "Add to route" on any place. You can have up to 10.</li><li>Put them in the order you want. You will see the road miles and driving time between each stop.</li><li>Press "Share route" to copy a link or make a poster card. Your friends see the same stops and can change their own copy. Your notes and dates are never shared.</li><li>Sign in to keep your road trips in your account and open them on any device.</li><li>Open it in Google Maps when you are ready to go, or print it.</li></ol>
<h2>Try one of these</h2>
${TRIPS.map(([name, text, ids], i) => `<section class="trip"><h3>${e(name)}</h3><p>${e(text)}</p><ul class="stops">${tripStops[i].map(l => `<li>${shot(l)}<a href="${placePath(l)}">${e(l.name)}</a></li>`).join('')}</ul><a class="btn" href="/#route=${ids.join('-')}">Open this route</a></section>`).join('\n')}</main>`);

// ── contact, privacy, credits, 404 ──
const simple = (o, h1, sub, body) => page(o, `<main class="page"><h1>${h1}</h1><p class="place-sub">${sub}</p>${body}</main>`);
simple({title:'Contact | Ghost Planner', description:'Send Ghost Planner a correction, a question, or a request from a venue owner or photographer.', url:'/contact/'}, 'Contact', 'Send a correction, a question, or a request from a venue owner or photographer.',
`<form class="sheet contact" name="contact" method="POST" action="/thanks/" data-netlify="true" netlify-honeypot="bot-field"><input type="hidden" name="form-name" value="contact"><p class="bot" aria-hidden="true"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<label>Your name<input name="name" autocomplete="name"></label><label>Email, so we can reply<input type="email" name="email" required autocomplete="email"></label><label>Message<textarea name="message" rows="7" required></textarea></label><button class="btn">Send message</button>
<p class="fine" style="margin-top:22px">We only use this to read and answer your message. <a href="/privacy/">Privacy</a></p></form>`);
simple({title:'Message sent | Ghost Planner', description:'Your message was sent.', url:'/thanks/', noindex:true}, 'Message sent', 'Thanks. We read every one.', '<a class="btn" href="/">Back to Ghost Planner</a>');
simple({title:'Privacy | Ghost Planner', description:'What Ghost Planner does with the information you give it.', url:'/privacy/'}, 'Privacy', 'Last updated 19 December 2026', `<div class="sheet">
<h2>What you send us</h2><p>When you use "Add a place", "Tell us" or the contact form, we receive what you type, including your name and email if you give them. Netlify, which hosts this site, processes the forms and records your IP address with them to catch spam. We use them to read, check and answer what you send. We may publish a story with the name you gave, but never your email. Ask through the <a href="/contact/">contact page</a> to have anything removed.</p>
<h2>What stays on your device</h2><p>If you do not sign in, your list, route, notes and journal are kept in your own browser. They are not sent to us. Clearing your browser data removes them.</p>
<h2>If you sign in</h2><p>You can sign in with Google or with a link sent to your email. Accounts are run on Supabase (servers in London). We store your email address, the name and picture Google shares, and what you save: places you want to visit or have been to, planned dates, private notes, road trips and your journal. Only you can see these. The same account works on US Ghost Planner. When you sign in, we only bring this browser's saved list into your account if you choose to.</p>
<h2>Ghost reviews</h2><p>A ghost review is published only after we have read it, under the name you choose, with your rating, what happened and your story. Your email, account and private notes are never shown. You can edit or delete your reviews at any time; an edited review is taken down until it is checked again. If you report a review, only we see the report.</p>
<h2>Your account</h2><p>Download everything you saved from your dashboard. To delete your account and everything in it, ask through the <a href="/contact/">contact page</a>.</p>
<h2>Services we use</h2><ul><li>Supabase runs sign-in and stores account data. Google handles "Continue with Google".</li><li>Google Analytics counts visits using cookies. You can block it in your browser or with <a href="https://tools.google.com/dlpage/gaoptout">Google's opt-out tool</a>.</li><li>Netlify keeps standard server logs.</li><li>The near me search sends the place or postcode you type to OpenStreetMap's Nominatim service.</li><li>The route planner sends the coordinates of the places on your route to OpenStreetMap's routing service to work out the drive.</li><li>Opening a place sends its coordinates to Open-Meteo to fetch the weather.</li><li>Map tiles and code libraries load from OpenStreetMap, Cloudflare and jsDelivr, which can see your IP address.</li></ul>
<h2>Your choices</h2><p>You can ask what information we hold about you, or ask us to correct or delete it, through the <a href="/contact/">contact page</a>. You can also complain to the Information Commissioner's Office at ico.org.uk.</p></div>`);
const CREDITS = fs.readFileSync(path.join(__dirname, 'credits-list.html'), 'utf8');
simple({title:'Artwork credits | Ghost Planner', description:'Photographers behind the poster artwork on the Ghost Planner home page.', url:'/credits.html'}, 'Artwork credits', 'The posters on the home page are drawn from photographs on Wikimedia Commons. Each one was cropped and recoloured, and some have a new sky and moon.',
`<div class="sheet">${CREDITS}<p>Each poster is shared under the same licence as the photograph it came from. The typeface is <a href="/fonts/LICENSE.txt">Cabin</a>, under the SIL Open Font License.</p></div>`);
simple({title:'Page not found | Ghost Planner', description:'This page has vanished.', url:'/404.html', noindex:true}, 'This page has vanished', 'It was here a minute ago.', '<a class="btn" href="/">Home page</a> <a class="btn btn-navy" href="/locations/">All haunted places</a>');

fs.writeFileSync(path.join(__dirname, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc>${lastmod.has(u) ? `<lastmod>${lastmod.get(u)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${N} places, ${REGIONS.length} regions, ${Object.keys(TYPES).length} types, ${cities.length} cities, ${ARTICLES.length} articles, ${guides.length} equipment guides. ${urls.length} addresses in the sitemap.`);

// ── checks: stop the update rather than publish something broken ──
const problems = [];
const ids = new Set();
for(const l of LOCATIONS){
  if(ids.has(l.id)) problems.push(`Two places have the number ${l.id}`);
  ids.add(l.id);
  if(!l.name || !l.city || !l.desc || !REGIONS.includes(l.region) || !TYPES[l.type]) problems.push(`${l.name || l.id}: name, city, desc, region or type is missing or unknown`);
  if(!(l.lat > 49 && l.lat < 61.5 && l.lng > -11 && l.lng < 2.5)) problems.push(`${l.name}: map position is outside the UK and Ireland`);
}
const exists = u => fs.existsSync(path.join(__dirname, u.endsWith('/') ? u + 'index.html' : u));
const titles = new Map();
for(const u of urls.filter(u => u !== '/')){
  const html = fs.readFileSync(path.join(__dirname, u.endsWith('/') ? u + 'index.html' : u), 'utf8'), title = html.match(/<title>(.*?)</)[1];
  if(titles.has(title)) problems.push(`Same title on ${u} and ${titles.get(title)}`);
  titles.set(title, u);
  for(const [, raw] of html.matchAll(/ (?:href|src)="(\/[^"]*)"/g)){
    const link = raw.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[#?].*/, '');
    if(link !== '/' && !exists(decodeURI(link))) problems.push(`${u} links to ${link}, which does not exist`);
  }
}
for(const [, link] of app.matchAll(/ href="(\/[^"#?$]*)"/g)) if(link !== '/' && !exists(link)) problems.push(`index.html links to ${link}, which does not exist`);
if(problems.length) throw new Error('Not published:\n' + [...new Set(problems)].slice(0, 30).join('\n'));

// ── link previews for shared road trips: the edge function looks place names up here ──
const tripData = Object.fromEntries(LOCATIONS.map(l => [l.id, [l.name, l.city, l.region]]));
Object.assign(tripData, Object.fromEntries(Object.entries(REPEATS_FOR_LINKS).map(([from, to]) => [from, tripData[to]])));
fs.mkdirSync(path.join(__dirname, 'netlify/edge-functions/trip-preview'), {recursive:true});
fs.writeFileSync(path.join(__dirname, 'netlify/edge-functions/trip-preview/trip-data.js'), `// Written by build.cjs. Place number: [name, city, region]\nexport const SITE = ${JSON.stringify({site:'uk', brand:'Ghost Planner', origin:SITE})};\nexport const VENUES = ${JSON.stringify(tripData)};\n`);

// ── accounts: every place on the site must already exist in the database, or saving it would fail ──
// New places need an additive migration adding (site 'uk', venue_id) to public.gp_venues before they go live.
if(ACCOUNTS) (async () => {
  try {
    const reply = await fetch(`${SB_URL}/rest/v1/gp_venues?select=venue_id&site=eq.uk&limit=5000`, {headers:{apikey:SB_KEY}, signal:AbortSignal.timeout(15000)});
    if(!reply.ok) throw new Error('HTTP ' + reply.status);
    const known = new Set((await reply.json()).map(r => r.venue_id));
    const missing = LOCATIONS.filter(l => !known.has(l.id));
    if(missing.length) throw Object.assign(new Error(`Not published: ${missing.length} places are not in the accounts database yet (${missing.slice(0, 10).map(l => l.id + ' ' + l.name).join(', ')}). Add them to public.gp_venues with a migration first.`), {fatal:true});
    const retired = [...known].filter(id => !LOCATIONS.some(l => l.id === id) && !REPEATS_FOR_LINKS[id]);
    if(retired.length) console.log(`Note: ${retired.length} venue numbers in the database are no longer on the site (${retired.slice(0, 10).join(', ')}). Keep them; saved lists may still point at them.`);
    console.log(`Accounts: all ${LOCATIONS.length} places are in the database.`);
  } catch(e){
    if(e.fatal){ console.error(e.message); process.exitCode = 1; }
    else console.warn('Accounts: could not check the venue list against the database (' + e.message + '). Building anyway.');
  }
})();
