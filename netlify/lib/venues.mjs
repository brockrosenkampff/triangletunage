// ============================================================
// TRIANGLE TUNAGE — the one and only venue list.
// Every function imports this file, and the website gets its copy
// from /api/events, so a venue change is ONE edit, here.
//
// group: which city tab the venue sits under on the site. The order is
//        always Raleigh · Durham · Chapel Hill, then Beyond.
// tier:  1 = SeatGeek (free, daily)   2 = venue website via Claude (weekly)
//        0 = skip (closed / paused)
// ============================================================
export const GROUPS = ['Raleigh', 'Durham', 'Chapel Hill', 'Beyond'];

export const VENUES = {
  // ---------------- Raleigh ----------------
  lincoln: {
    name: 'Lincoln Theatre', city: 'Raleigh', group: 'Raleigh', tier: 1,
    address: '126 E Cabarrus St, Raleigh, NC',
    seatgeekSlug: 'lincoln-theatre-raleigh',
    ticketBase: 'https://lincolntheatre.com/events/',
  },
  ritz: {
    name: 'The Ritz', city: 'Raleigh', group: 'Raleigh', tier: 1,
    address: '2820 Industrial Dr, Raleigh, NC',
    seatgeekSlug: 'the-ritz-raleigh',
    ticketBase: 'https://www.livenation.com/venue/KovZpZAJIedA/the-ritz-events',
  },
  pourhouse: {
    name: 'The Raleigh Pourhouse', city: 'Raleigh', group: 'Raleigh', tier: 2,
    address: '224 S Blount St, Raleigh, NC',
    searchQuery: 'The Pour House Music Hall Raleigh NC upcoming concerts live music',
    calendarUrl: 'https://www.pourhouseraleigh.com/calendar',
    ticketBase: 'https://www.pourhouseraleigh.com/calendar',
  },
  kings: {
    // Reopened (confirmed Oct 2026). Set tier to 0 if it ever closes again.
    name: 'Kings', city: 'Raleigh', group: 'Raleigh', tier: 2,
    address: '14 W Martin St, Raleigh, NC',
    searchQuery: 'Kings Raleigh NC upcoming live music events concerts',
    calendarUrl: 'https://www.kingsraleigh.com/',
    ticketBase: 'https://www.kingsraleigh.com/',
  },
  bowstring: {
    name: 'Bowstring Brewyard', city: 'Raleigh', group: 'Raleigh', tier: 2,
    address: 'Raleigh, NC',
    searchQuery: 'Bowstring Brewyard Raleigh NC upcoming live music events',
    calendarUrl: 'https://raleigh.bowstringbrewyard.com/live-music-and-events/',
    ticketBase: 'https://raleigh.bowstringbrewyard.com/live-music-and-events/',
  },
  redhat: {
    name: 'Red Hat Amphitheater', city: 'Raleigh', group: 'Raleigh', tier: 1,
    address: '500 S McDowell St, Raleigh, NC',
    seatgeekSlug: 'red-hat-amphitheater',
    ticketBase: 'https://www.etix.com/ticket/v/11080/red-hat-amphitheater-band-together',
  },
  walnutcreek: {
    name: 'Walnut Creek Amphitheatre', city: 'Raleigh', group: 'Raleigh', tier: 1,
    address: '3801 Rock Quarry Rd, Raleigh, NC',
    seatgeekSlug: 'coastal-credit-union-music-park-at-walnut-creek',
    ticketBase: 'https://www.livenation.com/venue/KovZpZAEkeaA/coastal-credit-union-music-park-at-walnut-creek-events',
  },
  lenovo: {
    name: 'Lenovo Center', city: 'Raleigh', group: 'Raleigh', tier: 1,
    address: '1400 Edwards Mill Rd, Raleigh, NC',
    seatgeekSlug: 'lenovo-center',
    ticketBase: 'https://www.ticketmaster.com/lenovo-center-tickets-raleigh/venue/49869',
  },

  // ---------------- Durham ----------------
  motorco: {
    name: 'Motorco Music Hall', city: 'Durham', group: 'Durham', tier: 1,
    address: '723 Rigsbee Ave, Durham, NC',
    seatgeekSlug: 'motorco-music-hall',
    ticketBase: 'https://www.etix.com/ticket/v/2000/motorco-music-hall',
  },
  pinhook: {
    name: 'The Pinhook', city: 'Durham', group: 'Durham', tier: 2,
    address: '117 W Main St, Durham, NC',
    searchQuery: 'The Pinhook Durham NC upcoming concerts live music events',
    calendarUrl: 'https://thepinhook.com/events/',
    ticketBase: 'https://thepinhook.com/events/',
  },
  stanczyk: {
    name: 'Stanczyks Music Bar', city: 'Durham', group: 'Durham', tier: 2,
    address: 'Durham, NC',
    searchQuery: 'Stanczyks Music Bar Durham NC upcoming live music events concerts',
    calendarUrl: 'https://www.stanczyksdurham.com/',
    ticketBase: 'https://www.stanczyksdurham.com/',
  },
  fruit: {
    name: 'The Fruit', city: 'Durham', group: 'Durham', tier: 2,
    address: '305 S Dillard St, Durham, NC',
    searchQuery: 'The Fruit Durham NC upcoming concerts live music events',
    calendarUrl: 'https://app.opendate.io/c/durham-fruit-337',
    ticketBase: 'https://app.opendate.io/c/durham-fruit-337',
  },
  carolina: {
    name: 'Carolina Theatre', city: 'Durham', group: 'Durham', tier: 2,
    address: '309 W Morgan St, Durham, NC',
    searchQuery: 'Carolina Theatre Durham NC upcoming concerts music events',
    calendarUrl: 'https://carolinatheatre.org/events/',
    ticketBase: 'https://carolinatheatre.org/events/',
  },
  dpac: {
    name: 'DPAC', city: 'Durham', group: 'Durham', tier: 1,
    address: '123 Vivian St, Durham, NC',
    seatgeekSlug: 'dpac-durham-performing-arts-center',
    ticketBase: 'https://dpacnc.com/events/',
  },

  // ---------------- Chapel Hill (with Carrboro) ----------------
  catscradle: {
    name: "Cat's Cradle", city: 'Carrboro', group: 'Chapel Hill', tier: 1,
    address: '300 E Main St, Carrboro, NC',
    seatgeekSlug: 'cats-cradle',
    // One venue to a fan, several listings on SeatGeek. Each extra room is
    // folded in under the same filter and shown with a small room badge.
    // When the Brewer Lane room opens and SeatGeek lists it, add it here:
    //   { slug: '<its seatgeek slug>', room: 'Brewer Lane' },
    seatgeekRooms: [
      { slug: 'cats-cradle',              room: null },
      { slug: 'cat-s-cradle-back-room-1', room: 'Back Room' },
    ],
    ticketBase: 'https://catscradle.com/',
  },
  local506: {
    name: 'Local 506', city: 'Chapel Hill', group: 'Chapel Hill', tier: 2,
    address: '506 W Franklin St, Chapel Hill, NC',
    searchQuery: 'Local 506 Chapel Hill NC upcoming concerts live music',
    calendarUrl: 'https://local506.com/events/',
    ticketBase: 'https://local506.com/events/',
  },

  // ---------------- Beyond ----------------
  koka: {
    name: 'Koka Booth Amphitheatre', city: 'Cary', group: 'Beyond', tier: 1,
    address: '8003 Regency Pkwy, Cary, NC',
    seatgeekSlug: 'koka-booth-amphitheatre',
    ticketBase: 'https://www.etix.com/ticket/v/8396/koka-booth-amphitheatre',
  },
  hawriver: {
    name: 'Haw River Ballroom', city: 'Saxapahaw', group: 'Beyond', tier: 2,
    address: '1711 Saxapahaw-Bethlehem Church Rd, Saxapahaw, NC',
    searchQuery: 'Haw River Ballroom Saxapahaw NC upcoming concerts live music',
    calendarUrl: 'https://www.hawriverballroom.com/calendar',
    ticketBase: 'https://www.hawriverballroom.com/calendar',
  },
};

// What the website needs to draw filters and cards. No search queries or slugs.
export function publicVenues() {
  const out = {};
  for (const [id, v] of Object.entries(VENUES)) {
    if (v.tier === 0) continue;
    out[id] = { name: v.name, city: v.city, group: v.group, address: v.address, url: v.ticketBase };
  }
  return out;
}

export const tierVenues = (tier) => Object.entries(VENUES).filter(([, v]) => v.tier === tier);
