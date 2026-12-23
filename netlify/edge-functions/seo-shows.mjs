// ============================================================
// TRIANGLE TUNAGE — homepage show list for search engines
// The calendar is drawn by JavaScript after the page opens, so the raw
// HTML has no show names in it. This edge function writes the upcoming
// shows into the page before it is sent:
//   1. a plain-text list (visually hidden, readable by Google and screen readers)
//   2. schema.org MusicEvent data, the format Google uses for event listings
//
// It reads /api/events (the Blobs cache). It never calls Claude.
// If anything fails, the normal page is sent unchanged.
// The finished page is cached on Netlify's CDN for 15 minutes.
// ============================================================

const MARK_LIST = '<!-- SEO_SHOWS -->';
const MARK_LD = '<!-- SEO_LD -->';
const MAX_LIST = 300; // keep the page light
const LD_DAYS = 30;   // structured data covers the next month, like before

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : '');
const pad = (n) => String(n).padStart(2, '0');

function easternToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
}
function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function longDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return `${DAYS[t.getUTCDay()]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}
function minutes(time) {
  const m = String(time || '').match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return null;
  let h = Number(m[1]) % 12; if (/pm/i.test(m[3])) h += 12;
  return h * 60 + Number(m[2]);
}

function buildList(events, venues) {
  const items = events.slice(0, MAX_LIST).map((e) => {
    const v = venues[e.venueId] || { name: e.venueId, city: '' };
    const where = [v.name, e.room, v.city].filter(Boolean).map(esc).join(', ');
    const time = e.time && e.time !== 'TBA' ? ` · ${esc(e.time)}` : '';
    const url = safeUrl(e.ticketUrl);
    const title = url ? `<a href="${esc(url)}" rel="noopener">${esc(e.title)}</a>` : esc(e.title);
    return `<li>${title} — ${where} — <time datetime="${esc(e.date)}">${esc(longDate(e.date))}</time>${time}</li>`;
  });
  return `<section class="sr-only" id="all-shows-text" aria-labelledby="all-shows-text-title">` +
    `<h2 id="all-shows-text-title">Upcoming live music in Raleigh, Durham and Chapel Hill</h2>` +
    `<ol>${items.join('')}</ol></section>`;
}

function buildLd(events, venues, today) {
  const limit = addDays(today, LD_DAYS);
  const graph = events.filter((e) => e.date <= limit).slice(0, 150).map((e) => {
    const v = venues[e.venueId] || { name: e.venueId, city: '' };
    const mins = minutes(e.time);
    const url = safeUrl(e.ticketUrl);
    return {
      '@type': 'MusicEvent',
      name: e.title,
      startDate: mins !== null ? `${e.date}T${pad(Math.floor(mins / 60))}:${pad(mins % 60)}` : e.date,
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'MusicVenue', name: v.name, address: e.address || v.address || `${v.city}, NC` },
      ...(url ? { url } : {}),
    };
  });
  // "<" escaped so a show title can never close the script tag
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json" id="ld-events">${json}</script>`;
}

export default async (request, context) => {
  const page = await context.next();
  const type = page.headers.get('content-type') || '';
  if (page.status !== 200 || !type.includes('text/html')) return page;

  try {
    const html = await page.clone().text();
    if (!html.includes(MARK_LIST)) return page;

    const res = await fetch(new URL('/api/events', request.url), { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`api/events HTTP ${res.status}`);
    const data = await res.json();
    const today = easternToday();
    const venues = data.venues || {};
    const events = (data.events || [])
      .filter((e) => e && e.title && e.date && e.date >= today)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (minutes(a.time) ?? 9999) - (minutes(b.time) ?? 9999)));
    if (!events.length) return page;

    const out = html
      .replace(MARK_LIST, buildList(events, venues))
      .replace(MARK_LD, buildLd(events, venues, today));

    const headers = new Headers(page.headers);
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('content-type', 'text/html; charset=UTF-8');
    headers.set('cache-control', 'public, max-age=0, must-revalidate');
    headers.set('netlify-cdn-cache-control', 'public, durable, s-maxage=900, stale-while-revalidate=3600');
    return new Response(out, { status: 200, headers });
  } catch (err) {
    console.warn('seo-shows: sending the page unchanged:', err.message);
    return page;
  }
};

export const config = { path: ['/', '/index.html'], cache: 'manual' };
