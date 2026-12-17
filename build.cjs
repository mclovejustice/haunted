// Builds every page except the main app. Run: node build.cjs (Netlify runs it on every update)
// Places come from LOCATIONS in index.html, articles from articles.js. Do not edit the built pages by hand:
// locations/, articles/, contact/, privacy/, thanks/, credits.html, 404.html, sitemap.xml
const fs = require('node:fs');
const path = require('node:path');
const { ARTICLES } = require('./articles.js');
const app = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const data = app.slice(app.indexOf('const LOCATIONS = ['), app.indexOf('// Saved lists may still hold'));
const { LOCATIONS, placePath } = new Function(data + '; return { LOCATIONS, placePath };')();

const SITE = 'https://ghostplanner.app', GA = 'G-8Q3GDTXMWE';
const urls = ['/'];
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
function page({title, description, url, image = '/og-image.png', schema = [], type = 'website', noindex, active = '', green}, body){
  if(!noindex) urls.push(url);
  const nav = [['/locations/','Directory'],['/#map','Map'],['/#route','Route planner',1],['/#equipment','Equipment',1],['/articles/','Articles'],['/#journal','My journal',1]];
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
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/cabin-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/pages.css">
${schema.map(s => `<script type="application/ld+json">${json(s)}</script>\n`).join('')}<script async src="https://www.googletagmanager.com/gtag/js?id=${GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA}');</script>
</head>
<body${green ? ' class="page-green"' : ''}>
<header class="site-head">
  <a class="site-logo" href="/">GhostPlanner</a>
  <nav class="site-nav" aria-label="Main">${nav.map(([u, n, opt]) => `<a class="nav-link${opt ? ' opt' : ''}${n === active ? ' active' : ''}" href="${u}">${n}</a>`).join('')}</nav>
</header>
${body}
<footer class="site-foot">
  <p><a href="/locations/">All ${N} places</a><a href="/articles/">Articles</a><a href="/#equipment">Equipment guides</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a><a href="/credits.html">Artwork credits</a></p>
  <p>For research and entertainment. Always respect private property. Some places need a waiver.</p>
</footer>
</body>
</html>
`);
}

// ── places ──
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
const card = l => `<a class="p-card" href="${placePath(l)}"><img src="${poster(l)}" width="600" height="400" loading="lazy" alt="${e(l.name)}, drawn as a poster"><b>${e(l.name)}</b><span>${e(l.city)}</span><i>${e(short(l.desc, 110))}</i></a>`;
function miles(a, b){
  const r = Math.PI / 180, x = Math.sin((b.lat-a.lat)*r/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;
  return 7918 * Math.asin(Math.sqrt(x));
}
const SCARE = ['', 'mild', 'unsettling', 'frightening', 'terrifying', 'extreme'];
const A_TYPE = {Castle:'Castle', House:'House', 'Inn / Pub':'Inn or pub', Church:'Church or abbey', Prison:'Prison', Hospital:'Hospital or asylum', Woodland:'Woodland or hill'};
const KIT = {House:['spiritbox','evp','emf'], Castle:['fullspectrum','emf','evp'], Prison:['evp','emf','spiritbox'], Church:['evp','fullspectrum','emf'], Hospital:['emf','spiritbox','evp'], Woodland:['thermal','fullspectrum','evp'], 'Inn / Pub':['spiritbox','evp','emf'], Other:['emf','evp','spiritbox']};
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
const bodies = new Map(ARTICLES.map(a => [a.slug, linkPlaces(a)]));

wipe('locations');
for(const l of LOCATIONS){
  const url = placePath(l), note = (l.priceNote || '').toLowerCase(), price = (l.price || '').toLowerCase();
  const home = /private residence|permission required/.test(note + price), gone = /demolish|no longer/.test(note);
  const access = gone ? 'The building has gone, only the site is left' : home ? 'Private. Do not turn up without permission' : price.startsWith('free') ? 'Free to visit' : l.price ? 'Admission or booking needed' : 'Check before you travel';
  const trail = [['Home','/'],['Haunted places','/locations/'],[l.region, regionUrl(l.region)],[l.name, url]];
  const near = LOCATIONS.filter(x => x !== l).map(x => ({x, d:miles(l, x)})).sort((a, b) => a.d - b.d).slice(0, 6);
  const read = [...(mentions.get(l.id) || [])].slice(0, 5);
  const place = {'@context':'https://schema.org','@type':'Place',name:l.name,description:l.desc,url:SITE + url,image:SITE + poster(l),address:{'@type':'PostalAddress',addressLocality:l.city,addressRegion:l.region,addressCountry:l.region === 'Ireland' ? 'IE' : 'GB'},geo:{'@type':'GeoCoordinates',latitude:l.lat,longitude:l.lng}};
  const q = encodeURIComponent(l.name), city = l.name.includes(l.city) ? '' : `, ${l.city}`;
  page({title:home || gone ? `${l.name}${city}: the haunting | Ghost Planner` : `${l.name}${city}: ghosts and ghost hunts | Ghost Planner`, description:l.desc, url, image:poster(l), schema:[place, crumbList(trail)], active:'Directory'}, `<main class="page">
${crumbs(trail)}
<h1>${e(l.name)}</h1>
<p class="place-sub">${inCity(l) ? `<a href="${cityUrl(l.city)}">${e(l.city)}</a>` : e(l.city)}, <a href="${regionUrl(l.region)}">${e(l.region)}</a></p>
<div class="pics${l.img ? '' : ' one'}">${l.img ? `<img src="${e(encodeURI(l.img))}" referrerpolicy="no-referrer" alt="${e(l.name)}" onerror="this.parentNode.classList.add('one');this.remove()">` : ''}<img src="${poster(l)}" alt="${e(l.name)}, drawn as a poster"></div>
<div class="place">
<div>
<h2>The story</h2>
<p>${e(l.desc)}</p>
${l.summary ? `<h2>What people report</h2>\n<p>${e(l.summary)}</p>` : ''}
${l.tags.length ? `<ul class="seen">${l.tags.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${l.source ? `<p class="fine">Sources: ${e(l.source)}</p>` : ''}
${l.testimonies.length ? `<h2>In their words</h2>\n${l.testimonies.map(t => `<blockquote>${e(t.text)}<footer>${e(t.author)}${t.source ? `, ${e(t.source)}` : ''}</footer></blockquote>`).join('\n')}` : ''}
${gone || home ? '' : `<h2>What to bring</h2>
<p>For a place like this: ${KIT[l.type].map(k => `<a href="/#article-${k}">${KIT_NAME[k]}</a>`).join(', ')}.</p>`}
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
<a class="btn" rel="nofollow" href="/?plan=${l.id}">Add to my route</a>`}
${home ? '' : `<a class="btn btn-navy" rel="nofollow" href="/?location=${l.id}&amp;story=1">Been there? Tell us</a>`}
</aside>
</div>
<h2>Haunted places nearby</h2>
<div class="poster-grid">${near.map(({x, d}) => card(x).replace(/<i>.*?<\/i>/, `<i>${d < 1 ? 'Under a mile away' : `About ${Math.round(d)} ${Math.round(d) === 1 ? 'mile' : 'miles'} away`}</i>`)).join('\n')}</div>
</main>`);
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
  `<main class="page">\n<h1>Every haunted place</h1>\n<p class="place-sub">${N} places in the UK and Ireland. <a href="/#directory">Search and filter them</a> or <a href="/#map">see them on the map</a>.</p>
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

// ── contact, privacy, credits, 404 ──
const simple = (o, h1, sub, body) => page(o, `<main class="page"><h1>${h1}</h1><p class="place-sub">${sub}</p>${body}</main>`);
simple({title:'Contact | Ghost Planner', description:'Send Ghost Planner a correction, a question, or a request from a venue owner or photographer.', url:'/contact/'}, 'Contact', 'Send a correction, a question, or a request from a venue owner or photographer.',
`<form class="sheet contact" name="contact" method="POST" action="/thanks/" data-netlify="true" netlify-honeypot="bot-field"><input type="hidden" name="form-name" value="contact"><p class="bot" aria-hidden="true"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<label>Your name<input name="name" autocomplete="name"></label><label>Email, so we can reply<input type="email" name="email" required autocomplete="email"></label><label>Message<textarea name="message" rows="7" required></textarea></label><button class="btn">Send message</button>
<p class="fine" style="margin-top:22px">We only use this to read and answer your message. <a href="/privacy/">Privacy</a></p></form>`);
simple({title:'Message sent | Ghost Planner', description:'Your message was sent.', url:'/thanks/', noindex:true}, 'Message sent', 'Thanks. We read every one.', '<a class="btn" href="/">Back to Ghost Planner</a>');
simple({title:'Privacy | Ghost Planner', description:'What Ghost Planner does with the information you give it.', url:'/privacy/'}, 'Privacy', 'Last updated 17 December 2026', `<div class="sheet">
<h2>What you send us</h2><p>When you use "Add a place", "Tell us" or the contact form, we receive what you type, including your name and email if you give them. Netlify, which hosts this site, processes the forms and records your IP address with them to catch spam. We use them to read, check and answer what you send. We may publish a story with the name you gave, but never your email. Ask through the <a href="/contact/">contact page</a> to have anything removed.</p>
<h2>What stays on your device</h2><p>Your list, route, notes and journal are kept in your own browser. If you sign in with Google, your journal is also saved to your account with Supabase, our database provider, so you can see it on other devices. We receive your name, email address and profile picture from Google.</p>
<h2>Services we use</h2><ul><li>Google Analytics counts visits using cookies. You can block it in your browser or with <a href="https://tools.google.com/dlpage/gaoptout">Google's opt-out tool</a>.</li><li>Netlify keeps standard server logs.</li><li>The near me search sends the place or postcode you type to OpenStreetMap's Nominatim service.</li><li>Opening a place sends its coordinates to Open-Meteo to fetch the weather.</li><li>Map tiles and code libraries load from OpenStreetMap, Cloudflare and jsDelivr, which can see your IP address.</li></ul>
<h2>Your choices</h2><p>You can ask what information we hold about you, or ask us to correct or delete it, through the <a href="/contact/">contact page</a>. You can also complain to the Information Commissioner's Office at ico.org.uk.</p></div>`);
const CREDITS = fs.readFileSync(path.join(__dirname, 'credits-list.html'), 'utf8');
simple({title:'Artwork credits | Ghost Planner', description:'Photographers behind the poster artwork on the Ghost Planner home page.', url:'/credits.html'}, 'Artwork credits', 'The posters on the home page are drawn from photographs on Wikimedia Commons. Each one was cropped and recoloured, and some have a new sky and moon.',
`<div class="sheet">${CREDITS}<p>Each poster is shared under the same licence as the photograph it came from. The typeface is <a href="/fonts/LICENSE.txt">Cabin</a>, under the SIL Open Font License.</p></div>`);
simple({title:'Page not found | Ghost Planner', description:'This page has vanished.', url:'/404.html', noindex:true}, 'This page has vanished', 'It was here a minute ago.', '<a class="btn" href="/">Home page</a> <a class="btn btn-navy" href="/locations/">All haunted places</a>');

fs.writeFileSync(path.join(__dirname, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${N} places, ${REGIONS.length} regions, ${Object.keys(TYPES).length} types, ${cities.length} cities, ${ARTICLES.length} articles. ${urls.length} addresses in the sitemap.`);
