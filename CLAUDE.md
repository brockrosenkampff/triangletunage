# Triangle Tunage

Live music calendar for the Raleigh-Durham-Chapel Hill area. Live at https://triangletunage.com. Instagram: @triangletunage.

## How to talk to Brock

Be direct and brief. Brock knows the Triangle music scene well but isn't a web developer, so explain hosting, git, or code choices in plain terms when they come up. Lead with what changed and what he needs to do, if anything.

## Deploying

- Netlify auto-deploys the `main` branch of GitHub repo `brockrosenkampff/triangletunage`.
- The local branch is `master`. Always push with `git push origin master:main`.
- Ask before pushing: a push goes live within a minute or two.
- After a push, verify by checking https://triangletunage.com/api/events.
- Never set a local `credential.helper` in this repo. macOS Keychain handles GitHub auth.
- Test functions locally with `netlify dev` before pushing when a change touches `netlify/`.

## Layout

- `index.html`: the whole frontend (vanilla JS, no framework, no build step).
- `netlify/lib/venues.mjs`: the one and only venue list. A venue change is one edit here. The site gets its copy from `/api/events`.
- `netlify/lib/fetchers.mjs`: shared fetch code, including `CLAUDE_MODELS`.
- `netlify/lib/venue-pages.mjs`: reads Lincoln Theatre's and Cat's Cradle's own calendar pages daily (free, no Claude) and merges them with SeatGeek. Outcome per page is in `meta.venuePages`.
- `netlify/lib/overrides.mjs`: hand-added shows and fixes, applied when the list is served.
- `netlify/functions/events.mjs`: serves `/api/events` from the Blobs cache. It never calls Claude.
- `netlify/functions/refresh-events.mjs`: scheduled daily refresh (Tier 1).
- `netlify/functions/refresh-tier2-background.mjs`: Tier 2 refresh, weekly by design.
- `netlify/edge-functions/seo-shows.mjs`: writes the upcoming show list and Google event tags into the homepage HTML (at the `SEO_SHOWS` / `SEO_LD` placeholders in `index.html`) so search engines can read them. Sends the normal page if anything fails. Cached 15 minutes.
- `audits/`: weekly audits and the fix list. `Instagram/`: weekly post images. Both are untracked; leave them out of commits unless asked.

## Data tiers

- Tier 1: SeatGeek API for big venues, daily. A venue can pull several SeatGeek listings via `seatgeekRooms` (Cat's Cradle Back Room uses this; it shares the Cat's Cradle filter chip).
- Tier 2: Claude API reads each venue's own calendar page first, web search as fallback, weekly. A per-venue guard keeps the previous list if a fetch fails.
- Keep Anthropic API spend minimal: Haiku first in `CLAUDE_MODELS`, Tier 2 stays weekly. Don't add work that calls Claude more often without asking.
- Tier 2 can "succeed" with an empty list or with invented events. Spot-check against the venue's real calendar; don't trust success counts.
- Ingest filters drop past-dated, far-future, and placeholder-titled events. Keep them.
- Secrets (`SEATGEEK_CLIENT_ID`, `ANTHROPIC_API_KEY`) live in Netlify environment variables. Never put keys in the repo.

## Brand (do not change without asking)

- Background `#0d0b14`, cream `#f5f0e8`, magenta `#c93b7a`, purple `#8b2fc9`, amber `#e8a020`.
- Fonts: Alfa Slab One (headlines), Playfair Display Italic (magenta accent only), DM Sans (body), Space Mono (labels).
- Color means city: Raleigh magenta, Durham purple, Chapel Hill/Carrboro amber, Beyond cream.
- City order is always Raleigh, Durham, Chapel Hill, then Beyond.
- Default view is the calendar, not the list.
- Hero text stays "Live Music." / "Your Triangle."

## Preferences

- No paid tools or free trials that roll into paid plans. The site has no analytics on purpose for now.

## Open items

- New venues.
- Weekly audit false alarms (Tier 2 being weekly is expected, not a bug).
- Cat's Cradle at 107 Brewer Lane: first shows Feb 4, 2027. Handled as a room of `catscradle` with its own address, not a separate venue. The old patch in `audits/` is not needed.
