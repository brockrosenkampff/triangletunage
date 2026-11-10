# Triangle Tunage

**Live Music. Your Triangle.** A live music calendar for Raleigh · Durham · Chapel Hill, at [triangletunage.com](https://triangletunage.com).

## How it works

- `index.html` is the whole website. One page, plain JavaScript, no build step. It does **not** contain the venue list; that arrives with the show data.
- `netlify/lib/venues.mjs` is the **one** venue list. Add, rename or pause a venue here and nowhere else.
- `netlify/lib/fetchers.mjs` is the shared code that fetches and cleans up shows.
- `netlify/functions/refresh-events.mjs` runs every day at 5am Eastern. It refreshes the big rooms from SeatGeek (free) and starts the weekly small-room job when it is due.
- `netlify/functions/refresh-tier2-background.mjs` is the weekly small-room job. For each small venue it reads the venue's own calendar page and has Claude (Haiku) pull the shows out. Web search is only a fallback. If a venue comes back empty or badly shrunken, last week's shows for that venue are kept.
- `netlify/functions/events.mjs` serves `/api/events` from the saved cache. It never calls Claude, so page views can not spend API credits.

## Adding a venue

Edit `netlify/lib/venues.mjs`:

- Big room on SeatGeek: `tier: 1` plus its `seatgeekSlug`.
- Small room: `tier: 2` plus `calendarUrl` (the page that lists its shows) and a `searchQuery`.
- A second room in the same building (like the Cat's Cradle Back Room): add it to that venue's `seatgeekRooms`.
- `group` decides the city tab: `Raleigh`, `Durham`, `Chapel Hill` or `Beyond`.
- To keep a non-music event off the calendar, add a phrase to `NON_MUSIC_TITLES` in `fetchers.mjs`.

## Deployment

Hosted on **Netlify**, auto-deploys from the `main` branch. The local branch is `master`, so pushes use:

```
git push origin master:main
```

Environment variables (Netlify → Site settings → Environment variables): `SEATGEEK_CLIENT_ID`, `ANTHROPIC_API_KEY`.

## Checking health

`https://triangletunage.com/api/events` → `meta`:

- `fetchedAt`: last daily run. `tier2FetchedAt`: last weekly small-room run (up to 8 days old is normal).
- `counts`: shows per venue. `tier2Detail`: per small venue, whether the last run was `ok` (and `via` page or search) or kept last week's list.

## Brand

- Logo: ThirdEye-B (`favicon.svg`, full versions in `Instagram/Logo/`). Everything else comes from it.
- Colors: stage black `#0d0b14` · cream `#f5f0e8` · magenta `#c93b7a` · purple `#8b2fc9` · amber `#e8a020`. Small-text tints: `#ee7fab` (magenta), `#bd92f4` (purple).
- Color means city: Raleigh magenta · Durham purple · Chapel Hill (with Carrboro) amber · Beyond cream.
- Fonts: Alfa Slab One (headlines) · Playfair Display Italic (the magenta accent only) · DM Sans (show titles, body) · Space Mono (times, labels).
- City order is always Raleigh · Durham · Chapel Hill. Calendar is the default view. Hero text stays "Live Music." / "Your Triangle."
