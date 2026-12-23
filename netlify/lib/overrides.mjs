// ============================================================
// TRIANGLE TUNAGE — hand edits to the show list.
// For shows the automatic feeds miss or get wrong. These are applied every
// time the list is served, so the daily and weekly refreshes can't undo them.
// Past dates drop off the site by themselves; clear out old entries whenever.
//
// ADD_SHOWS: a show the feeds don't have. If a feed picks it up later, this
//   entry wins and there is no double listing.
// FIX_SHOWS: change details on a show the feeds already have.
//
// match = a lowercase word or phrase found in the show's title.
// room and address are optional; leave them out for the venue's usual ones.
// ============================================================
const BREWER_LANE = { room: '107 Brewer Lane', address: '107 Brewer Lane, Carrboro, NC' };

export const ADD_SHOWS = [
  {
    venueId: 'lincoln', date: '2026-12-31', match: 'big something',
    title: 'Big Something w/ Michael Wilbur', time: '9:00 PM', doors: '8:00 PM',
    ticketUrl: 'https://www.etix.com/ticket/p/61521985/big-something-wmichael-wilbur-raleigh-lincoln-theatre?partner_id=100',
    source: 'https://lincolntheatre.com/events/',
  },
  {
    venueId: 'catscradle', date: '2026-12-31', match: 'new years ball', room: 'Back Room',
    title: "The All Y'all New Years Ball w/ All Y'all Country All-Stars, The Rattletraps", time: '8:00 PM', doors: '7:30 PM',
    ticketUrl: 'https://www.etix.com/ticket/p/41466391/the-all-yall-new-years-ballwith-all-yall-country-allstarsthe-rattletraps-carrboro-cats-cradle-back-room?partner_id=100',
    source: 'https://catscradle.com/events/',
  },
  {
    venueId: 'pinhook', date: '2026-12-31', match: 'dmc woodstock',
    title: 'DMC Woodstock / Chalcopyrite: A NYE Furry Rave', time: '10:00 PM', doors: '9:30 PM',
    ticketUrl: 'https://tickets.venuepilot.com/e/dmc-woodstock-chalcopyrite-2026-12-31-the-pinhook-durham-37c893',
    source: 'https://thepinhook.com/events/',
  },
  {
    venueId: 'catscradle', date: '2027-02-24', match: 'lucinda williams', ...BREWER_LANE,
    title: 'Lucinda Williams and Her Band w/ Danny Reidy Band', time: '7:00 PM', doors: '6:00 PM',
    ticketUrl: 'https://www.etix.com/ticket/p/40604825/lucinda-williams-and-her-bandwith-danny-reidy-band-carrboro-sweet-ds-cats-cradle-presents?partner_id=100',
    source: 'https://catscradle.com/events/',
  },
];

export const FIX_SHOWS = [
  { venueId: 'catscradle', date: '2027-02-04', match: 'snocaps', set: { ...BREWER_LANE } },
  { venueId: 'catscradle', date: '2027-02-05', match: 'snocaps', set: { ...BREWER_LANE } },
  { venueId: 'catscradle', date: '2027-02-18', match: 'dinosaur jr', set: { ...BREWER_LANE } },
];

const hits = (rule, e) =>
  e && e.venueId === rule.venueId && e.date === rule.date && String(e.title || '').toLowerCase().includes(rule.match);

export function applyOverrides(events, adds = ADD_SHOWS, fixes = FIX_SHOWS) {
  let out = events.map((e) => {
    const fix = fixes.find((f) => hits(f, e));
    return fix ? { ...e, ...fix.set } : e;
  });
  for (const { match, ...show } of adds) {
    const rule = { ...show, match };
    const fromFeed = out.find((e) => hits(rule, e));
    out = out.filter((e) => !hits(rule, e));
    out.push({ ...show, resaleUrl: fromFeed?.resaleUrl || null, dataSource: 'manual' });
  }
  return out;
}
