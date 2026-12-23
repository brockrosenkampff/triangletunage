// ============================================================
// TRIANGLE TUNAGE — /api/events
// Serves the show list the website draws from. It only READS the cache
// that refresh-events (daily) and refresh-tier2-background (weekly) fill.
//
// It never calls Claude. If the cache is ever empty or unreadable it falls
// back to SeatGeek only (free), so a cache problem can not spend credits.
//
// Environment variables: SEATGEEK_CLIENT_ID (ANTHROPIC_API_KEY is not used here)
// ============================================================
import { getStore } from '@netlify/blobs';
import { VENUES, GROUPS, publicVenues, tierVenues } from '../lib/venues.mjs';
import { fetchAllTier1, dedupeAndSort, countByVenue, isNonMusicTitle, safeUrl } from '../lib/fetchers.mjs';
import { applyOverrides } from '../lib/overrides.mjs';
import { mergeVenuePages } from '../lib/venue-pages.mjs';

// "Today" on the East Coast, so tonight's shows stay up until midnight local.
function easternToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
}

// Cleanup applied every time the list is served, so fixes show up right away
// even on events that were cached before a code change.
function tidy(events) {
  const today = easternToday();
  return events
    .filter((e) => e && e.title && e.date && VENUES[e.venueId] && VENUES[e.venueId].tier !== 0)
    .filter((e) => e.date >= today && !isNonMusicTitle(e.title))
    .map((e) => {
      const venue = VENUES[e.venueId];
      let ticketUrl = safeUrl(e.ticketUrl, safeUrl(venue.ticketBase));
      let resaleUrl = safeUrl(e.resaleUrl);
      // Older cached SeatGeek events carry the SeatGeek link as the ticket link.
      if (e.dataSource === 'seatgeek' && !resaleUrl && /(^|\.)seatgeek\.com$/i.test(new URL(ticketUrl).hostname)) {
        resaleUrl = ticketUrl;
        ticketUrl = safeUrl(venue.ticketBase);
      }
      let time = e.time || 'TBA';
      const m = String(time).match(/^(\d{1,2}):\d{2}\s*AM$/i);
      if (m && Number(m[1]) < 10) time = 'TBA'; // SeatGeek's placeholder time
      return {
        venueId: e.venueId, room: e.room || null, address: e.address || null, title: String(e.title), date: e.date,
        time, doors: e.doors && e.doors !== 'TBA' ? e.doors : null,
        genre: (e.dataSource === 'seatgeek' || e.dataSource === 'venue') && e.genre && e.genre !== 'Live Music' ? e.genre : null,
        ticketUrl, resaleUrl, dataSource: e.dataSource,
        // where the listing was found; the weekly Instagram job reads this
        source: safeUrl(e.source, e.dataSource === 'seatgeek' ? 'https://seatgeek.com' : safeUrl(venue.calendarUrl, ticketUrl)),
      };
    });
}

export default async (req) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=900', // 15-minute browser cache; Blobs is the real cache
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  const respond = (events, meta, status = 200) => {
    const clean = dedupeAndSort(tidy(applyOverrides(mergeVenuePages(events))));
    return new Response(JSON.stringify({
      events: clean,
      venues: publicVenues(),
      groups: GROUPS,
      meta: { ...meta, total: clean.length, counts: countByVenue(clean) },
    }), { status, headers });
  };

  // ---- Normal path: serve the cache ----
  let store = null;
  try {
    store = getStore('events-cache');
    const cached = await store.get('latest');
    if (cached) {
      const data = JSON.parse(cached);
      return respond(data.events || [], data.meta || {});
    }
    console.log('No cache yet — SeatGeek-only fetch (first deploy)');
  } catch (err) {
    console.warn('Cache read failed — SeatGeek-only fetch:', err.message);
  }

  // ---- Fallback: SeatGeek only. Never Claude from the public endpoint. ----
  const clientId = Netlify.env.get('SEATGEEK_CLIENT_ID');
  if (!clientId) return new Response(JSON.stringify({ error: 'Show data is not available right now', events: [], venues: publicVenues(), groups: GROUPS }), { status: 503, headers });

  const { events, results } = await fetchAllTier1(tierVenues(1), clientId);
  const meta = { fetchedAt: new Date().toISOString(), tier2FetchedAt: null, tier2Venues: null, results: { tier1: results, tier2: { success: 0, failed: 0 } }, fallback: true };
  // Seed the cache only if it was truly empty, so the scheduled jobs take over from here.
  try {
    if (store && results.success > 0 && !(await store.get('latest'))) {
      await store.set('latest', JSON.stringify({ events: dedupeAndSort(events), meta }));
    }
  } catch (err) { console.warn('Could not seed cache:', err.message); }
  return respond(events, meta);
};

export const config = { path: '/api/events' };
