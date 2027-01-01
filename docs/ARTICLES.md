# Article rewrites, UK and US

King Daniel, 1 January 2027: the old articles were poor. Rewrite all of them "to journalist level", with visuals that pop, on both sites. He approved two looks: the investigation (UK `features/haunted-london.js`, US `features/haunted-places-savannah.js`) and the how-to (UK `features/ghost-hunting-beginners.js`).
This file covers both repos: `mclovejustice/haunted` (UK) and `mclovejustice/us-ghost-planner` (US).

## How it works
A file in `features/` replaces the article with the same slug in `articles.js`. `feature.cjs` (keep both copies identical) draws it. An article is still to do if its slug has no file in `features/`.
- Investigation: `cases` with id, claim, h, kind (record, legend, wrong, hoax, open), optional stamp, text, optional pull.
- How-to: `sections` with h, text, and optional pic, cap, timeline, kit, cards, pull. Use `cite` for places whose sources back a claim in the text.
- Build: UK `node build.cjs`, US `node build-locations.cjs`. Never edit the built pages.

## Order
Biggest searches first, alternating sites: most haunted places (UK, then USA), haunted hotels, castles, Scotland, New Orleans, pubs, near me, Gettysburg, Salem, then states and regions, then how-tos, then the rest. October pages (Halloween) can come last.

## US articles that compete with each other
Merge each pair into the first, add a 301 redirect in `netlify.toml`, remove the second from `articles.js` and from every `related` list, and keep the best of both:
haunted-hotels-america + haunted-hotels-us; overnight-ghost-hunts + overnight-ghost-hunts-us; haunted-hospitals-america + haunted-hospitals-asylums; most-haunted-usa + haunted-locations-america.

## Writing rules
1. Every fact comes from that place's entry in `stories.js` or from a source opened in this run. If it is from a new source, add it to the place's story first. Nothing from memory, nothing from the old article unless it is checked. The old articles contain invented claims and closed venues.
2. Find the story in the evidence: who said it, when, and whether the building was there. Open on a scene or a contradiction, never on "X is one of the most haunted".
3. Seven to fifteen places in an investigation, each different in shape and length. A how-to gives the reader something to do tonight.
4. Real victims are people. No graphic detail, nothing about how someone took their life beyond that they died, no jokes about them.
5. Check `priceNote` and whether a place is closed or private. Never send readers to a private home or a closed venue.
6. Plain words. UK spelling on the UK site, US spelling on the US site. No "nestled", "steeped in history", "whether you're", "not just X but Y", no dash asides, no rows of three for rhythm, no neat closing line on every section. Vary the verdict stamps between articles.
7. `seoTitle` up to about 60 characters with the words people search first; `seoDesc` up to 155. Keep the slug.
8. Hero picture different from the first case, and no hero used twice across a site.

## Checks before each commit
Reread each claim against its source. Build with no errors. Look at each new page at 390 and 1280 wide: no sideways scroll, no broken or repeated pictures.
UK: any new place number must be in the database table `gp_venues` (site 'uk') before a live push, or the Netlify build stops on purpose.

## New articles, after the 80 rewrites
King Daniel, 1 January 2027: "add missing cities, and you need to do everything. Everything needs to be SEO perfection, and the articles need to be insanely good as well." Same standard, same rules, biggest searches first, alternating sites.
- UK cities: York, Edinburgh, Liverpool, Glasgow, Manchester, Birmingham, Newcastle, Stratford-upon-Avon, Leeds, then Pluckley and Pendle.
- US cities: San Antonio, St. Augustine, Charleston, Philadelphia, San Diego, Newport, Nashville, Portland, Galveston, Salt Lake City, Honolulu.
- UK types: prisons, hospitals and asylums, woods, churches, theatres, ghost walks by city, Ireland and Northern Ireland.
- US types: museums, bars and restaurants, theaters, bridges and roads, universities, ghost tours by city.
- US states with no article: Georgia, Wisconsin, Massachusetts, Oregon, Alabama, Nevada, Minnesota, Colorado, then the rest by number of places.
- An article needs at least seven places we hold with a sourced story. Where we hold fewer (York had three), add the missing places first, to the same standard as the existing ones: real address and coordinates, a licensed photo of the actual place, a sourced story, and whether it is open. Never add a private home as somewhere to visit. Each new UK place also needs its row in `gp_venues` before a live push, so list the new numbers in the log.
- No page for every wording. One strong page per city or type, which also answers the close variations.

## SEO checklist, for rewrites and new articles alike
1. One main search per page, and no other page on the site chasing the same one. A city article owns "most haunted places in <city>"; the city list page is titled as the list or map, and each links to the other.
2. The main search is in the title, the H1, the address, the first hundred words and the description, and reads naturally in all of them.
3. The opening answers the search straight away. Subheadings are the questions people ask (is it open, can you stay, is there a ghost tour, what happened there), each answered in its first sentence.
4. Structured data matches what is on the page: article with author, dates and image, breadcrumbs, and the list of places. No FAQ markup for questions that aren't shown.
5. Links both ways: the article to every place, its region or state and two or three related articles; those pages back to the article. Link text says what the page is.
6. Photos have real alt text, width and height, a small file and a credit. Only the top photo loads eagerly.
7. Real first-hand sources are linked. Show the date it was last checked, and change it only when something was checked.
8. In the sitemap, canonical to itself, indexable, no broken links, fine at 390 wide.
9. Before writing, read the top five results for that search. Ours must hold something they don't: a document, a date they got wrong, a place they missed, or whether it is open now.

## Log
- 1 Jan 2027: format built; London, beginners' guide (UK) and Savannah (US) written and live. 80 left.
- 1 Jan 2027, second run: UK most-haunted-places-uk, haunted-hotels, most-haunted-castles, most-haunted-scotland; US most-haunted-usa (took in haunted-locations-america), haunted-hotels-america (took in haunted-hotels-us), haunted-castles-usa. Not live yet. No new place numbers. 71 left (24 UK, 47 US). Next: New Orleans, pubs, near me (both), Gettysburg, Salem.
  - Heroes used so far: UK 103, 125, 102, 573, 9, 130. US 505, 5, 532, 324.
  - New facts went into the place stories first: UK 1, 4, 10, 82, 102, 154; US 2, 3, 4, 20, 103, 109, 219, 403, 562.
  - US photos come straight from Wikimedia, which the cloud workspace can't reach, so they can't be seen there. This run checked with the Commons API that each file exists with the licence we credit. Look at the three US pages once before they go live.
