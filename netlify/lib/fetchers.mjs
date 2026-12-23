// ============================================================
// TRIANGLE TUNAGE — shared fetch + cleanup code for all functions.
//   Tier 1: SeatGeek API (free)
//   Tier 2: read the venue's own calendar page, have Claude pull the
//           shows out of that text. Web search is only a fallback.
// ============================================================

// ---------- small helpers ----------
export const todayStr = () => new Date().toISOString().split('T')[0];
export function futureStr(months = 6) {
  const f = new Date();
  f.setMonth(f.getMonth() + months);
  return f.toISOString().split('T')[0];
}

// Only ever hand the website a normal web link. Anything else (javascript:,
// data:, junk text from a scraped page) falls back to the venue's own page.
export function safeUrl(url, fallback = null) {
  if (typeof url !== 'string') return fallback;
  const u = url.trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : fallback;
}

// Same show, same night, same venue = duplicate. Venue is part of the key so
// two rooms booking a same-named act on one night both survive.
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function dedupeAndSort(events) {
  const seen = new Set();
  const out = events.filter((e) => {
    // Shows read from a venue's page are merged with the other feeds later, by
    // mergeVenuePages, so both copies are kept in the cache until then.
    const page = /^venue/.test(e.dataSource || '') ? `${e.dataSource}|` : '';
    const key = `${page}${e.venueId}|${norm(e.title)}|${e.date}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

export function countByVenue(events) {
  const c = {};
  for (const e of events) c[e.venueId] = (c[e.venueId] || 0) + 1;
  return c;
}

// ---------- TIER 1: SeatGeek ----------
// Things SeatGeek lists at music venues that are not concerts.
const EXCLUDE_TYPES = ['sports', 'nhl', 'nba', 'nfl', 'mlb', 'mls', 'ncaa', 'hockey', 'basketball', 'football', 'baseball', 'soccer', 'comedy', 'theater', 'theatre', 'family', 'circus', 'wrestling', 'boxing', 'mma', 'monster_truck'];
const SPORTS_TEAMS = ['hurricanes', 'canadiens', 'bruins', 'penguins', 'capitals', 'rangers', 'islanders', 'devils', 'flyers', 'blue jackets', 'maple leafs', 'senators', 'panthers', 'lightning', 'red wings', 'sabres', 'predators', 'blackhawks', 'wild', 'avalanche', 'stars', 'blues', 'jets', 'oilers', 'flames', 'canucks', 'kraken', 'golden knights', 'sharks', 'ducks', 'kings', 'coyotes', 'wolfpack', 'nc state', 'tar heels', 'duke', 'blue devils', 'demon deacons', 'hornets', 'bobcats'];
// Add a phrase here to keep a non-music event off the calendar.
export const NON_MUSIC_TITLES = ['lantern festival', 'parking', 'vip upgrade', 'film screening', 'movie night', 'trivia', 'bingo', 'wrestling', 'comedy'];

export function isNonMusicTitle(title) {
  const t = String(title || '').toLowerCase();
  return NON_MUSIC_TITLES.some((p) => t.includes(p));
}

export function keepSeatGeekEvent(e) {
  const type = (e.type || '').toLowerCase();
  const title = (e.title || '').toLowerCase();
  const tax = (e.taxonomies || []).map((t) => (t.name || '').toLowerCase()).join(' ');
  if (EXCLUDE_TYPES.some((ex) => type.includes(ex) || tax.includes(ex))) return false;
  if (title.includes(' vs ') || title.includes(' vs. ')) return false;
  if (title.includes(' at ') && SPORTS_TEAMS.some((team) => title.includes(team))) return false;
  if (isNonMusicTitle(title)) return false;
  return true;
}

// SeatGeek puts a placeholder clock time (often 3:30 AM) on shows whose time
// is not set yet. Show "TBA" instead of a fake time.
export function seatGeekTime(e) {
  if (e.time_tbd || e.datetime_tbd || !e.datetime_local) return 'TBA';
  const m = String(e.datetime_local).match(/T(\d{2}):(\d{2})/);
  if (!m) return 'TBA';
  const h = Number(m[1]);
  const min = m[2];
  if (h < 10) return 'TBA'; // nobody plays at 3:30 in the morning
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function mapSeatGeekEvent(e, venueId, venue, room) {
  const dt = new Date(e.datetime_utc + 'Z');
  const date = e.datetime_local ? e.datetime_local.split('T')[0] : dt.toISOString().split('T')[0];
  const genres = (e.performers || []).flatMap((p) => (p.genres || []).map((g) => g.name)).filter(Boolean);
  return {
    venueId,
    room: room || null,
    title: e.short_title || e.title,
    date,
    time: seatGeekTime(e),
    doors: null,
    genre: genres[0] || null,
    // ticketUrl = the venue's own box office. resaleUrl = this show on SeatGeek.
    ticketUrl: safeUrl(venue.ticketBase),
    resaleUrl: safeUrl(e.url),
    source: safeUrl(e.url, 'https://seatgeek.com'),
    dataSource: 'seatgeek',
  };
}

async function fetchSeatGeekRoom(venueId, venue, clientId, slug, room) {
  const sg = (path) => `https://api.seatgeek.com/2/${path}${path.includes('?') ? '&' : '?'}client_id=${clientId}`;

  let res = await fetch(sg(`venues?slug=${slug}`));
  if (!res.ok) throw new Error(`SeatGeek venue lookup ${res.status} for ${venue.name}${room ? ' — ' + room : ''}`);
  let data = await res.json();
  if (!data.venues || data.venues.length === 0) {
    const q = room ? `${venue.name} ${room}` : venue.name;
    res = await fetch(sg(`venues?q=${encodeURIComponent(q)}&city=${encodeURIComponent(venue.city)}&state=NC`));
    if (!res.ok) return [];
    data = await res.json();
    if (!data.venues || data.venues.length === 0) return [];
  }
  const sgVenueId = data.venues[0].id;

  // Page through everything in the next 6 months (100 per page, 5 pages max).
  const raw = [];
  for (let page = 1; page <= 5; page++) {
    const r = await fetch(sg(`events?venue.id=${sgVenueId}&datetime_utc.gte=${todayStr()}&datetime_utc.lte=${futureStr()}&per_page=100&page=${page}`));
    if (!r.ok) {
      if (page === 1) throw new Error(`SeatGeek events ${r.status} for ${venue.name}`);
      break;
    }
    const d = await r.json();
    raw.push(...(d.events || []));
    if (!d.events || d.events.length < 100) break;
  }

  const kept = raw.filter(keepSeatGeekEvent);
  const dropped = raw.length - kept.length;
  if (dropped > 0) console.log(`SeatGeek: dropped ${dropped} non-music listing(s) at ${venue.name}`);
  return kept.map((e) => mapSeatGeekEvent(e, venueId, venue, room));
}

export async function fetchSeatGeekVenue(venueId, venue, clientId) {
  const rooms = venue.seatgeekRooms ?? [{ slug: venue.seatgeekSlug, room: null }];
  const results = await Promise.allSettled(rooms.map((r) => fetchSeatGeekRoom(venueId, venue, clientId, r.slug, r.room)));
  const events = [];
  let failures = 0;
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') events.push(...res.value);
    else { failures++; console.error(`SeatGeek room "${rooms[i].room ?? 'main'}" failed for ${venue.name}: ${res.reason?.message}`); }
  });
  if (failures === rooms.length) throw new Error(`All SeatGeek lookups failed for ${venue.name}`);
  return events;
}

// Runs every Tier 1 venue. Returns the events plus per-venue success/failure.
export async function fetchAllTier1(venues, clientId) {
  const results = { success: 0, failed: 0 };
  const events = [];
  const failedVenues = [];
  const settled = await Promise.allSettled(venues.map(([id, v]) => fetchSeatGeekVenue(id, v, clientId)));
  settled.forEach((r, i) => {
    const [id, v] = venues[i];
    if (r.status === 'fulfilled') {
      results.success++;
      console.log(`SeatGeek: ${v.name} → ${r.value.length} events`);
      events.push(...r.value);
    } else {
      results.failed++;
      failedVenues.push(id);
      console.error(`SeatGeek error for ${v.name}: ${r.reason?.message}`);
    }
  });
  return { events, results, failedVenues };
}

// ---------- TIER 2: Claude ----------
// Claude model IDs are pinned snapshots, so a retired model would take the
// whole tier down. Try each in order; fall through ONLY when the model itself
// is rejected. Haiku first: this is a simple extraction job.
const CLAUDE_MODELS = ['claude-haiku-4-5-20251001', 'claude-sonnet-4-6', 'claude-sonnet-5'];

function isModelNotFound(status, errText) {
  return (status === 404 || status === 400) && /model/i.test(errText);
}

async function callClaude({ apiKey, prompt, maxTokens, webSearchUses = 0, label, timeoutMs }) {
  let lastModelErr = null;
  for (let i = 0; i < CLAUDE_MODELS.length; i++) {
    const model = CLAUDE_MODELS[i];
    const body = { model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] };
    if (webSearchUses > 0) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: webSearchUses }];
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body),
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
    if (response.ok) {
      if (i > 0) console.warn(`MODEL FALLBACK: "${label}" succeeded on "${model}" after "${CLAUDE_MODELS[0]}" was rejected. Update CLAUDE_MODELS.`);
      return response.json();
    }
    const errText = await response.text();
    if (isModelNotFound(response.status, errText)) {
      console.error(`Model "${model}" rejected for "${label}": ${response.status} ${errText.slice(0, 200)} — trying next model`);
      lastModelErr = new Error(`Claude API rejected model ${model} (${response.status})`);
      continue;
    }
    // Billing, rate limit, overload: switching models will not help.
    console.error(`Claude API error for "${label}": ${response.status} ${errText.slice(0, 300)}`);
    throw new Error(`Claude API returned ${response.status}`);
  }
  console.error(`ALL MODELS REJECTED for "${label}" — every entry in CLAUDE_MODELS is dead.`);
  throw lastModelErr ?? new Error('All Claude models failed');
}

// Pulls the first complete top-level JSON array out of a reply. If the reply
// was cut off mid-array (ran out of tokens), keeps every complete show before
// the cut instead of throwing the whole venue away.
export function extractJsonArray(text) {
  let best = null, from = 0;
  while (true) {
    const start = text.indexOf('[', from);
    if (start === -1) break;
    let depth = 0, inString = false, escape = false, lastObjEnd = -1, end = -1;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escape) escape = false;
        else if (ch === '\\') escape = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') { inString = true; continue; }
      if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') {
        depth--;
        if (ch === '}' && depth === 1) lastObjEnd = i;
        if (depth === 0) { end = i; break; }
      }
    }
    let candidate = null;
    if (end !== -1) candidate = text.slice(start, end + 1);
    else if (lastObjEnd !== -1) candidate = text.slice(start, lastObjEnd + 1) + ']';
    // Claude sometimes writes a stray "[]" before the real list: keep the longest.
    if (candidate && (!best || candidate.length > best.length)) best = candidate;
    if (end === -1) break;
    from = end + 1;
  }
  return best;
}

// Turns a venue's web page into plain text Claude can read cheaply.
// Keeps link addresses (so each show's own ticket link survives) and any
// schema.org event data the page embeds.
export function htmlToText(html, baseUrl, maxChars = 60000) {
  const abs = (href) => { try { return new URL(href, baseUrl).href; } catch { return ''; } };
  const ld = [];
  html.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi, (_, j) => {
    if (/Event/i.test(j)) ld.push(j.trim());
    return '';
  });
  let t = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|head|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
      const label = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(#|mailto:|tel:|javascript:)/i.test(href)) return ` ${label} `;
      const u = abs(href);
      return u ? ` ${label} [${u}] ` : ` ${label} `;
    })
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/article|\/section|\/time)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;|&apos;/g, "'")
    .replace(/&ndash;|&mdash;/g, '-').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  const ldText = ld.length ? `STRUCTURED EVENT DATA FROM THE PAGE:\n${ld.join('\n').slice(0, Math.floor(maxChars / 2))}\n\nPAGE TEXT:\n` : '';
  return (ldText + t).slice(0, maxChars);
}

export async function fetchVenuePageText(venue) {
  const res = await fetch(venue.calendarUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TriangleTunage/1.0; +https://triangletunage.com)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`calendar page returned ${res.status}`);
  return htmlToText(await res.text(), venue.calendarUrl);
}

const RULES = (today, future) => `Today's date is ${today}. Only include shows dated ${today} through ${future}.

RULES — DATE ACCURACY MATTERS MORE THAN COVERAGE:
- Only return shows that are actually listed. Do NOT invent or guess.
- The "date" must be the date printed with that listing. If a listing shows no year, use the next time that month and day occurs on or after ${today}.
- NEVER roll a past show forward. If a listing's date is before ${today}, omit it.
- Never pair an artist with a date from a different listing.
- Never use a placeholder title like "TBA", "TBD", "Live Music" or "Special Guest".
- Music only: concerts, bands, DJ sets, singer-songwriters. No comedy, plays, ballet, film, trivia, markets, fundraisers or private events.
- If no time is listed, use "TBA". If there are no shows, return [].
- List each show once, even if the page repeats it.

Return ONLY a raw JSON array, no markdown and no explanation. Each item:
{"title":"Artist or show name as listed","date":"YYYY-MM-DD","time":"8:00 PM" or "TBA","doors":"7:00 PM" or null,"genre":"one or two words, or null if not stated","ticketUrl":"that show's own page or ticket link, or null","source":"URL where the listing appears"}`;

function cleanClaudeEvents(raw, venueId, venue, via) {
  const today = todayStr(), future = futureStr();
  const PLACEHOLDER = /^(tba|tbd|tbc|live music|special guest|announcement)$/i;
  return (Array.isArray(raw) ? raw : [])
    .filter((e) => {
      if (!e || !e.title || !e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return false;
      const title = String(e.title).trim();
      if (PLACEHOLDER.test(title) || isNonMusicTitle(title)) { console.warn(`Dropped "${title}" for ${venue.name}`); return false; }
      if (e.date < today || e.date > future) { console.warn(`Dropped out-of-range "${title}" (${e.date}) for ${venue.name}`); return false; }
      return true;
    })
    .map((e) => ({
      venueId,
      room: null,
      title: String(e.title).trim(),
      date: e.date,
      time: e.time && /\d/.test(String(e.time)) ? String(e.time) : 'TBA',
      doors: e.doors && /\d/.test(String(e.doors)) ? String(e.doors) : null,
      genre: e.genre && !/^live music$/i.test(e.genre) ? String(e.genre) : null,
      ticketUrl: safeUrl(e.ticketUrl, safeUrl(venue.ticketBase)),
      resaleUrl: null,
      source: safeUrl(e.source, safeUrl(venue.calendarUrl)),
      dataSource: 'claude',
      via, // 'page' = read from the venue's own site, 'search' = web search fallback
    }));
}

function parseClaudeReply(data, venue) {
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n')
    .replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  const jsonStr = extractJsonArray(text);
  if (!jsonStr) { console.warn(`No JSON array found for ${venue.name}`); return null; }
  try { return JSON.parse(jsonStr); }
  catch (err) { console.error(`JSON parse failed for ${venue.name}: ${err.message}. Snippet: ${text.slice(0, 200)}`); return null; }
}

// Tier 2 for one venue.
//  1. Read the venue's own calendar page and have Claude extract the shows.
//     No web search, so it is cheaper and the links point at the real listing.
//  2. If the page cannot be read, or holds no shows (some sites draw their
//     calendar with JavaScript), fall back to a 2-search web lookup.
export async function fetchClaudeVenue(venueId, venue, apiKey) {
  const today = todayStr(), future = futureStr();

  try {
    const pageText = await fetchVenuePageText(venue);
    if (pageText.length >= 500) {
      const data = await callClaude({
        apiKey, label: `${venue.name} (page)`, maxTokens: 8000, timeoutMs: 120000,
        prompt: `Below is the text of the events page for ${venue.name}, a music venue in ${venue.city}, NC (${venue.calendarUrl}). Links appear in [square brackets] after their text. Pull out every upcoming live music show.\n\n${RULES(today, future)}\n\n=== PAGE START ===\n${pageText}\n=== PAGE END ===`,
      });
      const events = cleanClaudeEvents(parseClaudeReply(data, venue), venueId, venue, 'page');
      if (events.length > 0) {
        console.log(`Claude: ${venue.name} → ${events.length} events from the venue's own page`);
        return events;
      }
      console.warn(`${venue.name}: page read fine but no shows found in it — trying web search`);
    } else {
      console.warn(`${venue.name}: page text too short (${pageText.length} chars) — trying web search`);
    }
  } catch (err) {
    // A billing/API failure will fail the search path too; let that surface there.
    console.warn(`${venue.name}: page path failed (${err.message}) — trying web search`);
  }

  const data = await callClaude({
    apiKey, label: `${venue.name} (search)`, maxTokens: 4000, webSearchUses: 2, timeoutMs: 90000,
    prompt: `You are a live music researcher. Find upcoming concerts at ${venue.name} in ${venue.city}, NC.\n\nDo UP TO 2 searches:\n1. "${venue.searchQuery}"\n2. Their website: ${venue.calendarUrl}\n\nPrefer the venue's own site over ticket resellers and aggregators.\n\n${RULES(today, future)}`,
  });
  const events = cleanClaudeEvents(parseClaudeReply(data, venue), venueId, venue, 'search');
  console.log(`Claude: ${venue.name} → ${events.length} events from web search`);
  return events;
}
