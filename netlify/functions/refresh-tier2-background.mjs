// ============================================================
// TRIANGLE TUNAGE — weekly small-room refresh (background, 15 min limit)
// For each small venue: read its own calendar page and have Claude pull the
// shows out (web search only as a fallback). Started by refresh-events when
// the small-room data is 6+ days old. It re-checks that itself, so hitting
// this URL over and over can not burn API credits.
//
// Environment variables: ANTHROPIC_API_KEY
// ============================================================
import { getStore } from '@netlify/blobs';
import { tierVenues } from '../lib/venues.mjs';
import { fetchClaudeVenue, dedupeAndSort, countByVenue, todayStr } from '../lib/fetchers.mjs';

const TIER2_REFRESH_DAYS = 6;

export default async () => {
  const apiKey = Netlify.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) { console.warn('Tier 2: no ANTHROPIC_API_KEY'); return; }

  const store = getStore('events-cache');
  const today = todayStr();

  let prev = null;
  try {
    const raw = await store.get('latest');
    if (raw) prev = JSON.parse(raw);
  } catch (e) { console.error('Tier 2: could not read cache:', e.message); return; }
  if (!prev) { console.warn('Tier 2: no cache yet, run refresh-events first'); return; }

  const venues = tierVenues(2);
  const configured = venues.map(([id]) => id).sort();
  const lastAt = prev.meta?.tier2FetchedAt;
  const venueSetChanged = JSON.stringify(prev.meta?.tier2Venues || null) !== JSON.stringify(configured);
  const prevClaude = (prev.events || []).filter((e) => e.dataSource === 'claude' && e.date >= today);
  if (lastAt && prevClaude.length > 0 && !venueSetChanged && Date.now() - Date.parse(lastAt) < TIER2_REFRESH_DAYS * 86400000) {
    console.log(`Tier 2 skipped: last refreshed ${lastAt}`);
    return;
  }

  console.log('Tier 2 refresh starting…');
  const settled = await Promise.allSettled(venues.map(([id, v]) => fetchClaudeVenue(id, v, apiKey)));

  // Decide venue by venue. "Finished without an error" is not the same as
  // "found the shows": an empty or badly shrunken result keeps last week's
  // shows for that venue rather than wiping its calendar.
  const results = { success: 0, failed: 0 };
  const detail = {};
  const fresh = [];
  settled.forEach((r, i) => {
    const [id, v] = venues[i];
    const before = prevClaude.filter((e) => e.venueId === id);
    if (r.status === 'rejected') {
      results.failed++;
      detail[id] = { status: 'error-kept-previous', shows: before.length };
      console.error(`Tier 2 error for ${v.name}: ${r.reason?.message} — kept ${before.length} previous shows`);
      fresh.push(...before);
      return;
    }
    const now = r.value;
    const shrunk = now.length === 0 ? before.length > 0 : (before.length >= 4 && now.length < before.length / 2);
    if (shrunk) {
      results.failed++;
      detail[id] = { status: 'shrunk-kept-previous', shows: before.length, found: now.length };
      console.warn(`CHECK: ${v.name} went from ${before.length} to ${now.length} shows — kept the previous list`);
      fresh.push(...before);
      return;
    }
    results.success++;
    detail[id] = { status: 'ok', shows: now.length, via: now[0]?.via || null };
    fresh.push(...now);
  });

  if (results.success === 0) { console.error('Tier 2: nothing usable from any venue, cache left as is'); return; }

  // Re-read right before writing so a daily refresh that ran meanwhile is not overwritten.
  let latest = prev;
  try {
    const raw = await store.get('latest');
    if (raw) latest = JSON.parse(raw);
  } catch (_) {}

  const events = dedupeAndSort([...(latest.events || []).filter((e) => e.dataSource !== 'claude'), ...fresh]);
  await store.set('latest', JSON.stringify({
    events,
    meta: {
      ...latest.meta,
      total: events.length,
      tier2FetchedAt: new Date().toISOString(),
      tier2Venues: configured,
      tier2Detail: detail,
      results: { ...(latest.meta?.results || {}), tier2: results },
      counts: countByVenue(events),
    },
  }));
  console.log(`Tier 2 complete: ${results.success} ok, ${results.failed} kept from last week, ${events.length} total stored. ${JSON.stringify(detail)}`);
};
