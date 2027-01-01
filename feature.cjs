// Long-form articles. Each file in features/ replaces the article with the same slug in articles.js.
// A feature is a reported piece: a hero picture, an opening, a table of verdicts, one section per place with a stamp, and the sources.
// Every fact in a section must already be in that place's story in stories.js, whose sources are listed at the foot of the article.
//   cases: {id, h, stamp, kind, text:[...], pull}   kind: record (it happened), legend (no record), wrong (the facts don't fit), hoax, open (nobody knows)
const fs = require('node:fs'), path = require('node:path');
const KINDS = {record:'On record', legend:'No record', wrong:"Doesn't add up", hoax:'Hoax', open:'Unexplained'};
function load(articles){
  const dir = path.join(__dirname, 'features');
  for(const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()){
    const x = require(path.join(dir, f)), a = articles.find(a => a.slug === x.slug);
    if(!a) throw new Error(`features/${f}: no article called ${x.slug}`);
    for(const k of ['title','desc','seoTitle','seoDesc','hero','updated','lede','end']) if(!x[k]) throw new Error(`features/${f}: ${k} is missing`);
    x.cases = x.cases || [];
    if(!x.cases.length && !x.sections) throw new Error(`features/${f}: needs cases or sections`);
    for(const c of x.cases) if(!KINDS[c.kind]) throw new Error(`features/${f}: unknown verdict ${c.kind}`);
    Object.assign(a, x, {feature:true});
  }
}
// A how-to guide has sections instead of cases: {h, text:[...], pic, timeline:[[when, what]], kit:[[name, price, why, link]], cards:[ids], pull}
// h: {e, place(id), story(id), picture(l, {lead}), link(l), visit(l)}
function render(a, h){
  const {e} = h, p = list => [].concat(list).map(t => `<p>${t}</p>`).join('\n'), stamp = c => `<span class="ft-stamp ft-${c.kind}">${e(c.stamp || KINDS[c.kind])}</span>`;
  if(a.sections) return guide(a, h, p);
  const cases = a.cases.map(c => ({...c, l:h.place(c.id)}));
  const sources = cases.map(c => [c.l, h.story(c.id)]).filter(([, s]) => s && s.sources);
  return `<div class="ft-lede">${p(a.lede)}</div>
<section class="ft-board" aria-labelledby="ft-board"><h2 id="ft-board">${e(a.boardTitle || 'The verdicts at a glance')}</h2>
<ol>${cases.map((c, i) => `<li><a href="#case-${i + 1}"><span class="ft-thumb">${h.picture(c.l, {small:true})}</span><span class="ft-row"><b>${e(c.l.name)}</b><span>${e(c.claim)}</span></span>${stamp(c)}</a></li>`).join('\n')}</ol></section>
${cases.map((c, i) => `<section class="ft-case" id="case-${i + 1}">
<figure>${h.picture(c.l, {})}</figure>
<div class="ft-head"><span class="ft-num" aria-hidden="true">${i + 1}</span><h2>${e(c.h)}</h2>${stamp(c)}</div>
${p(c.text[0])}${c.pull ? `\n<blockquote class="ft-pull">${e(c.pull)}</blockquote>` : ''}
${p(c.text.slice(1))}
<p class="ft-visit"><b>${e(c.l.name)}</b> ${e(h.visit(c.l))} <a href="${h.link(c.l)}">Full story and map</a></p>
</section>`).join('\n')}
<section class="ft-end"><h2>${e(a.end.h)}</h2>${p(a.end.text)}</section>
<details class="ft-sources"><summary>Where this comes from</summary><p>Every claim here was checked against the sources below. Spotted a mistake? <a href="${h.contact}">Tell us</a>.</p><ul>${sources.map(([l, s]) => `<li><b>${e(l.name)}</b>: ${s.sources.map(([n, u]) => `<a href="${e(u)}" rel="noopener">${e(n)}</a>`).join(', ')}</li>`).join('\n')}</ul></details>`;
}
function guide(a, h, p){
  const {e} = h, used = new Map(), put = l => (used.set(l.id, l), l);
  const part = s => `<section class="ft-part">
${s.pic ? `<figure>${h.picture(put(h.place(s.pic)), {})}<figcaption>${e(h.place(s.pic).name)}${s.cap ? `. ${e(s.cap)}` : ''}</figcaption></figure>` : ''}<h2>${e(s.h)}</h2>
${p(s.cards || s.kit ? s.text : s.text[0])}${s.pull ? `\n<blockquote class="ft-pull">${e(s.pull)}</blockquote>` : ''}
${s.timeline ? `<ol class="ft-time">${s.timeline.map(([t, x]) => `<li><b>${e(t)}</b><span>${e(x)}</span></li>`).join('')}</ol>` : ''}${s.kit ? `<ul class="ft-kit">${s.kit.map(([n, c, w, u]) => `<li><a href="${u}"><b>${e(n)}</b><i>${e(c)}</i><span>${e(w)}</span></a></li>`).join('')}</ul>` : ''}${s.cards ? `<div class="ft-cards">${s.cards.map(([id, w]) => { const l = put(h.place(id)); return `<a href="${h.link(l)}">${h.picture(l, {small:true})}<b>${e(l.name)}</b><span>${e(w)}</span><i>${e(h.visit(l))}</i></a>`; }).join('')}</div>` : ''}
${s.cards || s.kit ? '' : p(s.text.slice(1))}</section>`;
  const body = a.sections.map(part).join('\n'), src = [...used.values(), ...(a.cite || []).map(h.place)].filter((l, i, all) => all.indexOf(l) === i).map(l => [l, h.story(l.id)]).filter(([, s]) => s && s.sources);
  return `<div class="ft-lede">${p(a.lede)}</div>\n${body}
<section class="ft-end"><h2>${e(a.end.h)}</h2>${p(a.end.text)}</section>
${src.length ? `<details class="ft-sources"><summary>Where this comes from</summary><ul>${src.map(([l, s]) => `<li><b>${e(l.name)}</b>: ${s.sources.map(([n, u]) => `<a href="${e(u)}" rel="noopener">${e(n)}</a>`).join(', ')}</li>`).join('\n')}</ul></details>` : ''}`;
}
const words = html => html.replace(/<[^>]+>/g, ' ').split(/\s+/).length;
module.exports = {load, render, words};
