// ============================================================
// TRIANGLE TUNAGE — daily refresh (5:00 AM Eastern)
// Refreshes the big rooms from SeatGeek (free, a few seconds), carries the
// small-room shows over untouched, and starts the weekly small-room job
// (refresh-tier2-background.mjs) when it is due.
//
// Scheduled functions are cut off at 30 seconds, which is why the slow,
// paid Claude work lives in the background function instead.
//
// Environment variables: SEATGEEK_CLIENT_ID, ANTHROPIC_API_KEY
// ============================================================
import { getStore } from '@netlify/blobs';
import { tierVenues } from '../lib/venues.mjs';
import { fetchAllTier1, dedupeAndSort, countByVenue, todayStr } from '../lib/fetchers.mjs';
import { fetchVenuePages } from '../lib/venue-pages.mjs';

export const TIER2_REFRESH_DAYS = 6; // runs on the 7th morning, so weekly

export default async () => {
  console.log('Starting daily event refresh…');
  const clientId = Netlify.env.get('SEATGEEK_CLIENT_ID');
  const anthropicApiKey = Netlify.env.get('ANTHROPIC_API_KEY');
  const today = todayStr();
  const store = getStore('events-cache');

  let prev = null;
  try {
    const raw = await store.get('latest');
    if (raw) prev = JSON.parse(raw);
  } catch (e) { console.warn('Could not read previous cache:', e.message); }
  const prevMeta = prev?.meta || {};
  const prevEvents = (prev?.events || []).filter((e) => e.date >= today);
  const prevClaude = prevEvents.filter((e) => e.dataSource === 'claude');
  const prevSeatGeek = prevEvents.filter((e) => e.dataSource === 'seatgeek');

  // Small-room shows are carried over; the background job replaces them weekly.
  const all = [...prevClaude];
  // Lincoln Theatre and Cat's Cradle: also read their own calendar pages (free).
  const pagesJob = fetchVenuePages(prevEvents);
  let tier1Results = { success: 0, failed: 0 };

  if (clientId) {
    const { events, results, failedVenues } = await fetchAllTier1(tierVenues(1), clientId);
    tier1Results = results;
    all.push(...events);
    // A venue whose lookup failed today keeps yesterday's shows instead of going blank.
    if (failedVenues.length) {
      const kept = prevSeatGeek.filter((e) => failedVenues.includes(e.venueId));
      console.warn(`SeatGeek failed for ${failedVenues.join(', ')} — kept ${kept.length} of yesterday's shows`);
      all.push(...kept);
    }
  } else {
    console.error('SEATGEEK_CLIENT_ID is missing — keeping yesterday\'s big-room shows');
    all.push(...prevSeatGeek);
  }

  const pages = await pagesJob;
  all.push(...pages.events);

  const events = dedupeAndSort(all);
  const counts = countByVenue(events);

  // Loud log lines for anything that looks wrong, so the function log is the health check.
  const prevCounts = countByVenue(prevEvents);
  for (const [id, v] of tierVenues(1)) {
    const now = counts[id] || 0, before = prevCounts[id] || 0;
    if (before >= 4 && now < before / 2) console.warn(`CHECK: ${v.name} dropped from ${before} to ${now} shows`);
  }

  await store.set('latest', JSON.stringify({
    events,
    meta: {
      total: events.length,
      fetchedAt: new Date().toISOString(),
      tier2FetchedAt: prevMeta.tier2FetchedAt || null,
      tier2Venues: prevMeta.tier2Venues || null,
      tier2Detail: prevMeta.tier2Detail || null,
      venuePages: pages.detail,
      results: { tier1: tier1Results, tier2: prevMeta.results?.tier2 || { success: 0, failed: 0 } },
      counts,
    },
  }));
  console.log(`Refresh complete: ${events.length} events stored`);

  // ---- Start the weekly small-room job if it is due ----
  const configuredTier2 = tierVenues(2).map(([id]) => id).sort();
  const venueSetChanged = JSON.stringify(prevMeta.tier2Venues || null) !== JSON.stringify(configuredTier2);
  const last = prevMeta.tier2FetchedAt;
  const due = !last || venueSetChanged || prevClaude.length === 0 || Date.now() - Date.parse(last) >= TIER2_REFRESH_DAYS * 86400000;
  if (anthropicApiKey && due) {
    try {
      const base = Netlify.env.get('URL') || 'https://triangletunage.com';
      const res = await fetch(`${base}/.netlify/functions/refresh-tier2-background`, { method: 'POST' });
      console.log(`Tier 2 background job started: HTTP ${res.status}`);
    } catch (err) { console.error('Could not start Tier 2 background job:', err.message); }
  } else {
    console.log(`Tier 2 not due (last refreshed ${last})`);
  }
};

// Daily at 9am UTC (5am Eastern in winter, 5am EDT is 9am UTC in summer too)
export const config = { schedule: '0 9 * * *' };
