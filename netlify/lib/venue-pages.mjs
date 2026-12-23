// ============================================================
// TRIANGLE TUNAGE — shows read straight from a venue's own calendar page.
// Free: plain code, no Claude. Runs every day with the SeatGeek refresh.
//
// Works for venues whose site uses the "RHP Events" WordPress plugin, which
// labels each date, time and title. Today: Lincoln Theatre, Cat's Cradle.
// SeatGeek misses many smaller shows at both; this fills them in.
//
// Cat's Cradle also lists shows it puts on in other rooms, so each show is
// filed by the venue named in its own web address (PLACES below).
// ============================================================
import { futureStr, isNonMusicTitle, safeUrl, todayStr } from './fetchers.mjs';

export const VENUE_PAGES = {
  lincoln: 'https://lincolntheatre.com/events/',
  catscradle: 'https://catscradle.com/events/',
};

// Venue part of a show's web address -> where it goes on our site.
const PLACES = {
  'lincoln-theatre': { venueId: 'lincoln' },
  'cats-cradle': { venueId: 'catscradle' },
  'cats-cradle-back-room': { venueId: 'catscradle', room: 'Back Room' },
  'cats-cradle-presents-at-107-brewer-lane': { venueId: 'catscradle', room: '107 Brewer Lane', address: '107 Brewer Lane, Carrboro, NC' },
  'haw-river-ballroom': { venueId: 'hawriver' },
  'motorco-music-hall': { venueId: 'motorco' },
  'the-pinhook': { venueId: 'pinhook' },
  'local-506': { venueId: 'local506' },
  stanczyks: { venueId: 'stanczyk' },
  kings: { venueId: 'kings' },
  'the-ritz-raleigh': { venueId: 'ritz' },
};

// Calendar entries to leave out: not a show, not at one of our venues, or a
// multi-night ticket (each night has its own listing).
const NOT_SHOWS = /\bart show\b|super carlin|\bnorth hills\b|\b\d+[ -]?(day|night)s? (pass|package|ticket)\b/i;

const NAMED = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é' };
const text = (html) => String(html || '')
  .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m)
  .replace(/\s+/g, ' ').trim();

// Text of the first element whose class list contains `cls`.
function field(html, cls) {
  const m = html.match(new RegExp(`<([a-z0-9]+)\\b[^>]*class\\s*=\\s*"[^"]*${cls}[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'i'));
  return m ? text(m[2]) : '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// "Thu, Dec 31" or "Dec 31" -> "2026-12-31". The page gives no year, so take
// the next time that date comes around, and check it against the weekday.
export function readDate(label, today) {
  const m = String(label).match(/(?:\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+)?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i);
  if (!m) return null;
  const mm = MONTHS.indexOf(m[2].toLowerCase()) + 1;
  const tail = `${String(mm).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const year = Number(today.slice(0, 4));
  const date = `${year}-${tail}` >= today ? `${year}-${tail}` : `${year + 1}-${tail}`;
  if (m[1] && DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] !== m[1].toLowerCase()) return null;
  return date;
}

function readTime(label, word) {
  const m = String(label).match(new RegExp(`${word}:?\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)`, 'i'));
  return m ? `${Number(m[1])}:${m[2] || '00'} ${m[3].toUpperCase()}` : null;
}

// Turns one calendar page into shows. `off` lists shows marked postponed or
// cancelled, so a stale SeatGeek listing for them can be taken down too.
export function parseVenuePage(html, homeId, pageUrl, today = todayStr(), until = futureStr()) {
  const shows = [], off = [];
  const blocks = String(html).split(/(?=<div\b[^>]*class\s*=\s*"[^"]*\beventWrapper\b)/i)
    .filter((b) => /^<div\b[^>]*\beventWrapper\b/i.test(b));

  const add = (place, title, label, times, url) => {
    const date = readDate(label, today);
    if (!title || !date || date > until) return;
    if (isNonMusicTitle(title) || NOT_SHOWS.test(title)) return;
    title = title.replace(/\s+w\/\s*TBA$/i, '');
    const show = {
      venueId: place.venueId, room: place.room || null, address: place.address || null, title, date,
      time: readTime(times, 'show') || 'TBA', doors: readTime(times, 'doors'), genre: null,
      ticketUrl: safeUrl(url, pageUrl), resaleUrl: null, source: pageUrl, dataSource: 'venue',
    };
    (/\b(postponed|cancell?ed)\b/i.test(title) ? off : shows).push(show);
  };

  for (const block of blocks) {
    if (/^<div\b[^>]*rhpEventSeries\b/i.test(block)) {
      // Several nights by one act, listed together. Skip the multi-night pass.
      const title = field(block, 'rhpEventHeader').replace(/\s+(series|20\d\d)$/i, '');
      for (const night of block.split(/(?=<li\b[^>]*rhp-event-series-individual)/i).slice(1)) {
        const link = (night.match(/<a\b[^>]*href\s*=\s*"(https?:[^"]+)"/i) || [])[1]?.replace(/&#0?38;|&amp;/g, '&');
        if (/\d-?(night|day)s?-?(pass|package|ticket)|(pass|package)-raleigh/i.test(link || '')) continue;
        add({ venueId: homeId }, title, field(night, 'rhp-event-series-date '), field(night, 'rhp-event-series-time'), link);
      }
      continue;
    }
    const url = (block.match(/<a\b[^>]*class\s*=\s*"url"[^>]*href\s*=\s*"(https?:[^"]+)"/i) || block.match(/href\s*=\s*"(https?:[^"]*\/event\/[^"]+)"/i) || [])[1] || '';
    const slug = (url.match(/\/event\/[^/]+\/([^/?#]+)/) || [])[1];
    const place = slug ? PLACES[slug] : { venueId: homeId }; // no venue in the address = the home venue
    const title = field(block, 'rhp-event__title--list');
    if (!place) { if (title) console.warn(`${homeId} page: skipped "${title}" (venue "${slug}" is not on our list)`); continue; }
    const support = field(block, 'eventSubHeader').replace(/^(w\/|with)\s+/i, '');
    const status = field(block, 'rhp-event-cta');
    const full = support && !/presents|sold out|free show/i.test(support) ? `${title} w/ ${support}` : title;
    const tag = (status.match(/\b(postponed|cancell?ed)\b/i) || [])[0];
    add(place, tag ? `${full} (${tag})` : full, field(block, 'singleEventDate'), field(block, 'rhp-event__time-text--list'), url);
  }
  return { shows, off };
}

// Reads every page. A page that fails, or suddenly shows far fewer events than
// yesterday (a site redesign, say), keeps yesterday's shows for that page.
export async function fetchVenuePages(prevEvents = []) {
  const events = [], detail = {};
  await Promise.all(Object.entries(VENUE_PAGES).map(async ([id, pageUrl]) => {
    const before = prevEvents.filter((e) => (e.dataSource === 'venue' || e.dataSource === 'venue-off') && e.source === pageUrl);
    const had = before.filter((e) => e.dataSource === 'venue').length;
    try {
      const res = await fetch(pageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TriangleTunage/1.0; +https://triangletunage.com)', Accept: 'text/html' },
        redirect: 'follow', signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`page returned ${res.status}`);
      const { shows, off } = parseVenuePage(await res.text(), id, pageUrl);
      if (shows.length < 5 || shows.length < had / 2) throw new Error(`only ${shows.length} shows found (had ${had})`);
      events.push(...shows, ...off.map((e) => ({ ...e, dataSource: 'venue-off' })));
      detail[id] = { status: 'ok', shows: shows.length };
      console.log(`Venue page: ${id} → ${shows.length} shows`);
    } catch (err) {
      events.push(...before);
      detail[id] = { status: 'error-kept-previous', shows: had, error: err.message };
      console.error(`CHECK: venue page for ${id} failed: ${err.message} — kept ${had} previous shows`);
    }
  }));
  return { events, detail };
}

// Same act? True when most words of the shorter title appear in the longer one,
// or the headliner alone (before "w/", a dash, a colon or a bracket) does.
const FILLER = new Set(['the', 'a', 'an', 'and', 'of', 'to', 'in', 'at', 'on', 'with', 'w', 'tour', 'live', 'show', 'presents', 'tribute', 'band', 'experience', 'ultimate']);
const words = (t) => {
  const all = String(t).normalize('NFKD').replace(/['’]s\b/gi, '').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const main = all.filter((w) => !FILLER.has(w));
  return new Set(main.length ? main : all);
};
const headliner = (t) => String(t).split(/\s+(?:w\/|with|[-–—])\s*|[:(]/i)[0];
export function sameAct(a, b) {
  return overlap(a, b) || overlap(headliner(a), b) || overlap(a, headliner(b));
}
function overlap(a, b) {
  const x = words(a), y = words(b);
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  return small.size > 0 && [...small].filter((w) => big.has(w)).length / small.size >= 0.6;
}

// Combines page shows with the other feeds, one listing per show.
//  - At the page's own venue, the page wins (right room, time and link) and
//    keeps SeatGeek's genre and resale link.
//  - At other venues, the existing listing wins; the page only fills gaps.
export function mergeVenuePages(events) {
  const pages = events.filter((e) => e.dataSource === 'venue');
  const off = events.filter((e) => e.dataSource === 'venue-off');
  let feed = events.filter((e) => e.dataSource !== 'venue' && e.dataSource !== 'venue-off');
  const match = (p) => (e) => e.venueId === p.venueId && e.date === p.date && sameAct(e.title, p.title);
  feed = feed.filter((e) => !off.some((p) => match(p)(e)));
  const added = [];
  for (const p of pages) {
    const twin = feed.find(match(p));
    if (!twin) { added.push(p); continue; }
    if (VENUE_PAGES[p.venueId] !== p.source) continue;
    feed = feed.filter((e) => e !== twin);
    added.push({ ...p, genre: twin.genre || null, resaleUrl: twin.resaleUrl || null });
  }
  return [...feed, ...added];
}
