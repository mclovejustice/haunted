// Link previews for shared road trips. Crawlers (WhatsApp, Facebook, Slack, iMessage) do not run JavaScript,
// so the title, description and poster for /route-planner/?stops=9-8-67&t=York+After+Dark are written into the page here.
// Only place numbers and the optional title the sender chose are read from the link. Nothing private is ever in it.
import {VENUES, SITE} from './trip-data.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
function scene(stops){
  const count = list => { const n = {}; list.forEach(x => n[x] = (n[x] || 0) + 1); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
  const region = count(stops.map(s => s[2])), city = count(stops.map(s => s[1]));
  if(SITE.site === 'uk'){
    if(region === 'Scotland') return 'scotland';
    if(region === 'Wales') return 'wales';
    if(region === 'Ireland' || region === 'Northern Ireland') return 'ireland';
    return /London/i.test(city || '') ? 'london' : 'shambles';
  }
  const where = st => Object.keys(SITE.regions).find(k => SITE.regions[k].includes(st)) || 'midwest';
  return count(stops.map(s => where(s[2])));
}

export default async (request, context) => {
  const response = await context.next();
  try {
    const url = new URL(request.url);
    const raw = url.searchParams.get('stops') || '';
    if(!/^\d{1,4}(-\d{1,4}){0,99}$/.test(raw)) return response;
    const ids = [...new Set(raw.split('-').map(Number))].filter(id => VENUES[id]).slice(0, 10), stops = ids.map(id => VENUES[id]);
    if(!stops.length) return response;
    const title = (url.searchParams.get('t') || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60);
    const places = stops.map(s => s[0]);
    const heading = `${title || `A ${stops.length}-stop haunted road trip`} | ${SITE.brand}`;
    const desc = `${stops.length} haunted ${stops.length === 1 ? 'stop' : 'stops'}: ${places.slice(0, 5).join(', ')}${places.length > 5 ? ` and ${places.length - 5} more` : ''}. Open the route, see the drive and plan your own.`;
    const image = `${SITE.origin}/images/og/trip-${scene(stops)}.jpg`;
    const share = new URL(url.pathname, SITE.origin); share.searchParams.set('stops', ids.join('-')); if(title) share.searchParams.set('t', title);
    let html = await response.text();
    const meta = (prop, value, attr = 'property') => {
      const re = new RegExp(`<meta ${attr}="${prop}" content="[^"]*">`);
      const tag = `<meta ${attr}="${prop}" content="${esc(value)}">`;
      html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>');
    };
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(heading)}</title>`);
    meta('og:title', heading); meta('og:description', desc); meta('og:image', image); meta('og:url', share.href);
    meta('og:image:width', '1200'); meta('og:image:height', '630'); meta('og:image:alt', `Travel poster for ${title || 'a haunted road trip'}`);
    meta('twitter:card', 'summary_large_image', 'name'); meta('twitter:image', image, 'name'); meta('description', desc, 'name');
    html = html.replace(/<meta name="robots" content="[^"]*">\n?/, '').replace('</head>', '<meta name="robots" content="noindex">\n</head>');
    const headers = new Headers(response.headers);
    headers.delete('content-length'); headers.set('cache-control', 'public, max-age=0, must-revalidate');
    return new Response(html, {status:response.status, headers});
  } catch(e){
    return response;
  }
};
