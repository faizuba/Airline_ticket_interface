/* ==========================================================
   Nimbus Air — data: utils, airports, aircraft, flights, seat maps
   ========================================================== */
(function () {
  const NB = (window.NB = window.NB || {});

  /* ---------- small utils ---------- */
  NB.hash = (str) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  NB.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  NB.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  NB.lerp = (a, b, t) => a + (b - a) * t;
  NB.easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  NB.easeOut = (t) => 1 - Math.pow(1 - t, 3);
  NB.money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  /** Honour the OS 'reduce motion' setting, and follow it if it changes while the page is open. */
  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  NB.reducedMotion = !!(motionQuery && motionQuery.matches);
  if (motionQuery && motionQuery.addEventListener) motionQuery.addEventListener('change', (e) => { NB.reducedMotion = e.matches; });
  NB.fmtDur = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;

  /* ---------- geo ---------- */
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  NB.rad = rad; NB.deg = deg;
  NB.distanceKm = (a, b) => {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };
  NB.bearing = (a, b) => {
    const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
    const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
    return (deg(Math.atan2(y, x)) + 360) % 360;
  };
  NB.compass = (b) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8];
  const toVec = (p) => [Math.cos(rad(p.lat)) * Math.cos(rad(p.lon)), Math.cos(rad(p.lat)) * Math.sin(rad(p.lon)), Math.sin(rad(p.lat))];
  const fromVec = (v) => ({ lat: deg(Math.atan2(v[2], Math.hypot(v[0], v[1]))), lon: deg(Math.atan2(v[1], v[0])) });
  /** Great-circle points between a and b (spherical linear interpolation). */
  NB.gcPoints = (a, b, n) => {
    const va = toVec(a), vb = toVec(b);
    const d = Math.acos(NB.clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (d < 1e-6) { out.push({ lat: a.lat, lon: a.lon }); continue; }
      const s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
      out.push(fromVec([va[0] * s1 + vb[0] * s2, va[1] * s1 + vb[1] * s2, va[2] * s1 + vb[2] * s2]));
    }
    return out;
  };

  /* ---------- sun ---------- */
  /** Approximate solar elevation and azimuth (degrees, azimuth clockwise from north). */
  NB.sunPos = (date, lat, lon) => {
    const d = date.getTime() / 86400000 - 10957.5; // days since J2000.0
    const g = rad(357.529 + 0.98560028 * d);
    const q = 280.459 + 0.98564736 * d;
    const L = rad(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
    const e = rad(23.439 - 0.00000036 * d);
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
    const dec = Math.asin(Math.sin(e) * Math.sin(L));
    const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
    const H = rad(gmst * 15 + lon) - ra;
    const phi = rad(lat);
    const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
    return { el: deg(el), az: (deg(az) + 360) % 360 };
  };
  /** Which side of the aircraft faces the sun for most of the daylight part of a flight. */
  NB.sunSide = (f) => {
    const N = 24, pts = NB.gcPoints(f.from, f.to, N);
    let left = 0, right = 0, day = 0;
    for (let i = 1; i < N; i++) {
      const p = pts[i];
      const t = new Date(f.dep.getTime() + (i / N) * f.blockMin * 60000);
      const sun = NB.sunPos(t, p.lat, p.lon);
      if (sun.el < -3) continue;
      day++;
      if (sun.el > 70) continue; // overhead: neither side gets much more
      const rel = (sun.az - NB.bearing(p, pts[i + 1]) + 360) % 360;
      if (rel > 15 && rel < 165) right++;
      else if (rel > 195 && rel < 345) left++;
    }
    const dayFrac = day / (N - 1);
    if (dayFrac < 0.2) return { side: null, night: true, dayFrac };
    const side = right > left * 1.4 ? 'right' : left > right * 1.4 ? 'left' : null;
    return { side, night: false, dayFrac };
  };

  /* ---------- time zones ---------- */
  /** Building an Intl.DateTimeFormat is slow (it loads time-zone and locale data), and a
      search or a page of flight cards formats hundreds of times. So each kind of format
      below is built once per time zone and reused. */
  const FORMATS = {
    parts: ['en-US', { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }],
    time: ['en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }],
    date: ['en-GB', { weekday: 'short', day: '2-digit', month: 'short' }],
    day: ['en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }],
    shortDate: ['en-GB', { day: '2-digit', month: 'short' }],
  };
  const formatters = new Map();
  const formatter = (kind, tz) => {
    const key = `${kind} ${tz}`;
    let f = formatters.get(key);
    if (!f) {
      const [locale, opts] = FORMATS[kind];
      f = new Intl.DateTimeFormat(locale, { timeZone: tz, ...opts });
      formatters.set(key, f);
    }
    return f;
  };
  NB.tzOffsetMin = (tz, date) => {
    const parts = formatter('parts', tz).formatToParts(date);
    const m = {};
    parts.forEach((p) => (m[p.type] = p.value));
    const asUTC = Date.UTC(+m.year, +m.month - 1, +m.day, +m.hour % 24, +m.minute, +m.second);
    return Math.round((asUTC - date.getTime()) / 60000);
  };
  /** True for a real calendar day written YYYY-MM-DD. JavaScript quietly rolls
      impossible dates forward (2027-02-30 becomes 2 March), so the day has to come
      back unchanged, not just parse. */
  NB.isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !isNaN(new Date(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
  /** A Date for wall-clock time hh:mm on dateStr (YYYY-MM-DD) in tz. */
  NB.zonedDate = (dateStr, hh, mm, tz) => {
    const [y, mo, d] = dateStr.split('-').map(Number);
    const guess = Date.UTC(y, mo - 1, d, hh, mm);
    // The offset is read at `guess`, which is hours away from the real instant. If the
    // clocks change in between (06:40 in New York on the day daylight saving starts),
    // that offset is wrong, so read it again at the first answer and use that one.
    const first = guess - NB.tzOffsetMin(tz, new Date(guess)) * 60000;
    return new Date(guess - NB.tzOffsetMin(tz, new Date(first)) * 60000);
  };
  /** Hours the destination clock is ahead of the origin clock when you land (negative = behind). */
  NB.timeShift = (f) => (NB.tzOffsetMin(f.to.tz, f.arr) - NB.tzOffsetMin(f.from.tz, f.arr)) / 60;
  /** The same change as your body feels it: never more than 12 hours either way. */
  NB.bodyShift = (h) => ((((h % 24) + 36) % 24) - 12) || 0;
  NB.fmtTime = (date, tz) => formatter('time', tz).format(date);
  NB.fmtDate = (date, tz) => formatter('date', tz).format(date);
  NB.fmtDay = (date, tz) => formatter('day', tz).format(date);
  NB.fmtShortDate = (date, tz) => formatter('shortDate', tz).format(date).toUpperCase();

  /* ---------- airports ---------- */
  const ap = (code, city, name, lat, lon, tz) => ({ code, city, name, lat, lon, tz });
  NB.airports = {
    JFK: ap('JFK', 'New York', 'John F. Kennedy Intl', 40.6413, -73.7781, 'America/New_York'),
    LAX: ap('LAX', 'Los Angeles', 'Los Angeles Intl', 33.9416, -118.4085, 'America/Los_Angeles'),
    SFO: ap('SFO', 'San Francisco', 'San Francisco Intl', 37.6213, -122.379, 'America/Los_Angeles'),
    ORD: ap('ORD', 'Chicago', "O'Hare Intl", 41.9742, -87.9073, 'America/Chicago'),
    MIA: ap('MIA', 'Miami', 'Miami Intl', 25.7959, -80.287, 'America/New_York'),
    YYZ: ap('YYZ', 'Toronto', 'Toronto Pearson', 43.6777, -79.6248, 'America/Toronto'),
    LHR: ap('LHR', 'London', 'Heathrow', 51.47, -0.4543, 'Europe/London'),
    CDG: ap('CDG', 'Paris', 'Charles de Gaulle', 49.0097, 2.5479, 'Europe/Paris'),
    AMS: ap('AMS', 'Amsterdam', 'Schiphol', 52.3105, 4.7683, 'Europe/Amsterdam'),
    FRA: ap('FRA', 'Frankfurt', 'Frankfurt am Main', 50.0379, 8.5622, 'Europe/Berlin'),
    DXB: ap('DXB', 'Dubai', 'Dubai Intl', 25.2532, 55.3657, 'Asia/Dubai'),
    SIN: ap('SIN', 'Singapore', 'Changi', 1.3644, 103.9915, 'Asia/Singapore'),
    HKG: ap('HKG', 'Hong Kong', 'Hong Kong Intl', 22.308, 113.9185, 'Asia/Hong_Kong'),
    HND: ap('HND', 'Tokyo', 'Haneda', 35.5494, 139.7798, 'Asia/Tokyo'),
    SYD: ap('SYD', 'Sydney', 'Kingsford Smith', -33.9399, 151.1753, 'Australia/Sydney'),
  };

  /* ---------- aircraft ----------
     Geometry in metres. wing.rootLE is the wing-root leading edge as a fraction of length.
     Cabin layouts use '|' for aisles; rows are inclusive. */
  const perksJ_long = ['Lie-flat suite', 'Direct aisle access', 'Lounge', 'Priority boarding'];
  const perksW = ['Wider recliner', 'Leg rest', 'Premium dining', '2 bags'];
  const perksY = ['Seatback screen', 'Meals included', 'USB-C power'];
  NB.aircraft = {
    A220: {
      id: 'A220', maker: 'Airbus', name: 'A220-300', nick: '', body: 'narrow',
      length: 38.7, span: 35.1, fusW: 3.7, mach: 0.78, cruiseKmh: 829, range: 6300, ceiling: 41000,
      co2: 0.075, engines: '2 × Pratt & Whitney PW1500G', engShort: 'PW1500G',
      blurb: 'Whisper-quiet geared turbofans and a 2-3 layout, so only one middle seat per row.',
      wing: { rootLE: 0.4, root: 6.2, tip: 1.5, sweep: 26, kink: 0.34, eng: 0.33, nacL: 4.8, nacW: 2.2, tipStyle: 'plain' },
      cabins: [
        { id: 'J', name: 'Business', layout: 'AC|DF', rows: [1, 3], pitch: 0.97, fareMult: 2.9, perks: ['2-2 recliner', 'Lounge', 'Priority boarding'] },
        { id: 'Y', name: 'Economy', layout: 'AC|DEF', rows: [5, 28], pitch: 0.79, exits: [11], skip: [13], fareMult: 1, perks: perksY },
      ],
    },
    A21N: {
      id: 'A21N', maker: 'Airbus', name: 'A321neo', nick: '', body: 'narrow',
      length: 44.51, span: 35.8, fusW: 3.95, mach: 0.78, cruiseKmh: 833, range: 7400, ceiling: 39800,
      co2: 0.071, engines: '2 × CFM LEAP-1A', engShort: 'LEAP-1A',
      blurb: 'The long, efficient single-aisle workhorse. Sharklet wingtips trim fuel burn by up to 4%.',
      wing: { rootLE: 0.375, root: 6.4, tip: 1.6, sweep: 26, kink: 0.34, eng: 0.34, nacL: 5.2, nacW: 2.5, tipStyle: 'sharklet' },
      cabins: [
        { id: 'J', name: 'Business', layout: 'AC|DF', rows: [1, 4], pitch: 1.0, fareMult: 3.1, perks: ['2-2 recliner', 'Lounge', 'Priority boarding'] },
        { id: 'Y', name: 'Economy', layout: 'ABC|DEF', rows: [7, 36], pitch: 0.79, exits: [12, 25], skip: [13], fareMult: 1, perks: perksY },
      ],
    },
    B789: {
      id: 'B789', maker: 'Boeing', name: '787-9', nick: 'Dreamliner', body: 'wide',
      length: 62.8, span: 60.1, fusW: 5.77, mach: 0.85, cruiseKmh: 903, range: 14010, ceiling: 43000,
      co2: 0.073, engines: '2 × GE GEnx-1B', engShort: 'GEnx-1B',
      blurb: 'Carbon-composite fuselage, bigger dimmable windows and a lower cabin altitude, so you land less tired.',
      wing: { rootLE: 0.37, root: 11.2, tip: 2.0, sweep: 32, kink: 0.34, eng: 0.31, nacL: 7.2, nacW: 3.4, tipStyle: 'raked' },
      cabins: [
        { id: 'J', name: 'Business', layout: 'A|EF|K', rows: [1, 8], pitch: 1.95, fareMult: 4.6, perks: perksJ_long },
        { id: 'W', name: 'Premium Economy', layout: 'AC|DEF|HK', rows: [20, 25], pitch: 0.97, fareMult: 1.8, perks: perksW },
        { id: 'Y', name: 'Economy', layout: 'ABC|DEF|HJK', rows: [30, 53], pitch: 0.79, exits: [30, 42], fareMult: 1, perks: perksY },
      ],
    },
    A359: {
      id: 'A359', maker: 'Airbus', name: 'A350-900', nick: 'XWB', body: 'wide',
      length: 66.8, span: 64.75, fusW: 5.96, mach: 0.85, cruiseKmh: 903, range: 15000, ceiling: 43100,
      co2: 0.068, engines: '2 × Rolls-Royce Trent XWB', engShort: 'Trent XWB',
      blurb: 'Extra-wide body with near-vertical sidewalls and curved, morphing wingtips built for ultra-long haul.',
      wing: { rootLE: 0.37, root: 11.8, tip: 2.0, sweep: 31, kink: 0.34, eng: 0.31, nacL: 7.6, nacW: 3.6, tipStyle: 'curved' },
      cabins: [
        { id: 'J', name: 'Business', layout: 'A|EF|K', rows: [1, 10], pitch: 1.9, fareMult: 4.8, perks: perksJ_long },
        { id: 'W', name: 'Premium Economy', layout: 'AC|DEFG|HK', rows: [20, 24], pitch: 0.97, fareMult: 1.85, perks: perksW },
        { id: 'Y', name: 'Economy', layout: 'ABC|DEF|HJK', rows: [30, 55], pitch: 0.79, exits: [30, 44], fareMult: 1, perks: perksY },
      ],
    },
    B77W: {
      id: 'B77W', maker: 'Boeing', name: '777-300ER', nick: '', body: 'wide',
      length: 73.9, span: 64.8, fusW: 6.2, mach: 0.84, cruiseKmh: 905, range: 13650, ceiling: 43100,
      co2: 0.084, engines: '2 × GE90-115B', engShort: 'GE90-115B',
      blurb: 'The big twin. Its GE90 engines are as wide as a 737 fuselage. 3-4-3 in economy.',
      wing: { rootLE: 0.375, root: 12.8, tip: 2.3, sweep: 32, kink: 0.34, eng: 0.3, nacL: 8.0, nacW: 4.2, tipStyle: 'raked' },
      cabins: [
        { id: 'J', name: 'Business', layout: 'A|EF|K', rows: [1, 12], pitch: 1.9, fareMult: 4.7, perks: perksJ_long },
        { id: 'Y', name: 'Economy', layout: 'ABC|DEFG|HJK', rows: [30, 62], pitch: 0.79, exits: [30, 46], fareMult: 1, perks: perksY },
      ],
    },
  };
  NB.cabinColor = { J: '#ffd894', W: '#b7a6ff', Y: '#6fe3ff' };
  NB.seatCount = (ac) => ac.cabins.reduce((s, c) => {
    const rows = c.rows[1] - c.rows[0] + 1 - (c.skip ? c.skip.length : 0);
    return s + rows * c.layout.replace(/\|/g, '').length;
  }, 0);
  NB.cfgString = (c) => c.layout.split('|').map((g) => g.length).join('-');

  /* ---------- checked bags ----------
     The one place the bag allowance lives. Keep it in step with the cabin perks
     above: a test checks that any perk like '2 bags' matches. */
  NB.bagsIncluded = { J: 2, W: 2, Y: 0 };
  /** Price of a passenger's checked bag by position (0 = first bag): $35, then $45 each. */
  const bagPrice = (i) => (i === 0 ? 35 : 45);
  /** Total fee for `count` checked bags in a cabin; the cabin's included bags are free. */
  NB.bagFee = (cabinId, count) => {
    let fee = 0;
    for (let i = NB.bagsIncluded[cabinId] || 0; i < count; i++) fee += bagPrice(i);
    return fee;
  };
  /** One-line explanation of the bag allowance for the details step. */
  NB.bagNote = (cabinId, cabinName) => {
    const incl = NB.bagsIncluded[cabinId] || 0;
    return incl
      ? `${incl} included with ${cabinName}, then $${bagPrice(incl)} each`
      : `First bag $${bagPrice(0)}, then $${bagPrice(1)} each`;
  };
  /** Most checked bags one passenger can add. */
  NB.bagMax = 3;
  /** Bags a booking starts with: the ones the cabin includes, so no paid bag is ever pre-selected. */
  NB.defaultBags = (cabinId) => Math.min(NB.bagsIncluded[cabinId] || 0, NB.bagMax);
  /** Keep a bag count a whole number from 0 to NB.bagMax. */
  NB.clampBags = (n) => NB.clamp(Math.round(Number(n) || 0), 0, NB.bagMax);
  /** What `count` bags cost in a cabin, as shown beside the stepper: "No bags", "Included" or "+$80". */
  NB.bagFeeLabel = (cabinId, count) => {
    if (!count) return 'No bags';
    const fee = NB.bagFee(cabinId, count);
    return fee ? '+' + NB.money(fee) : 'Included';
  };
  /** The bags line on the review step: "2 bags (included)", "1 bag ($35)", "3 bags (2 included, +$45)". */
  NB.bagSummary = (cabinId, count) => {
    const n = NB.clampBags(count);
    const words = `${n} bag${n === 1 ? '' : 's'}`;
    if (!n) return 'No checked bags';
    const included = Math.min(n, NB.bagsIncluded[cabinId] || 0);
    const fee = NB.bagFee(cabinId, n);
    if (!fee) return `${words} (included)`;
    return included ? `${words} (${included} included, +${NB.money(fee)})` : `${words} (${NB.money(fee)})`;
  };

  /* ---------- passenger details ----------
     The details step asks for names "exactly as they appear on the passport". Passports
     print letters (in any alphabet, with accents) plus spaces, hyphens, apostrophes and
     sometimes a full stop, so that's what a name may contain: "José", "Anne-Marie",
     "O'Brien" and "Nguyễn" pass, "Ada2" and "<b>" don't. */
  NB.nameMax = 40;
  /** Trim a name and squeeze runs of spaces to one, as it will be printed on the pass. */
  NB.cleanName = (v) => String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
  /** What's wrong with a name, in a few words, or null if it's fine. `which` is "first" or "last". */
  NB.nameProblem = (v, which = 'first') => {
    const name = NB.cleanName(v);
    if (!name) return `Enter your ${which} name`;
    if (name.length > NB.nameMax) return `Keep it to ${NB.nameMax} characters`;
    if (!/^[\p{L}\p{M} '’.-]+$/u.test(name)) return 'Letters only: no digits or symbols';
    if (!/\p{L}/u.test(name)) return 'Include at least one letter';
    return null;
  };
  /** What's wrong with an email address, or null if it looks deliverable. */
  NB.emailProblem = (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v == null ? '' : v).trim()) ? null : 'Enter an email like you@example.com');
  /** Every problem with the details step at once: { first, last, email }, each a message or null. */
  NB.paxProblems = (pax) => ({
    first: NB.nameProblem(pax.first, 'first'),
    last: NB.nameProblem(pax.last, 'last'),
    email: NB.emailProblem(pax.email),
  });

  /* ---------- price breakdown ----------
     What the review step lists and the "Confirm & pay" button charges. Taxes and
     fees are 11% of the fare plus $38, rounded to the dollar; seat and bag fees
     aren't taxed. Every part is a whole number of dollars, so the rows always
     add up to the total shown. */
  NB.priceBreakdown = (fare, cabinId, seat, bags) => {
    const seatFee = seat ? seat.price : 0;
    const bagFee = NB.bagFee(cabinId, bags);
    const taxes = Math.round(fare * 0.11 + 38);
    return { fare, seatFee, bagFee, taxes, total: fare + seatFee + bagFee + taxes };
  };

  /** Rough CO₂ per passenger in kg: a fixed take-off and landing share plus distance × the
      aircraft's economy rate (aircraft.co2, kg per passenger-km), scaled for the extra floor
      space premium cabins take up. Business is ×1.5 on narrow-bodies and ×2.9 with lie-flat beds. */
  NB.co2 = (f, cabin = 'Y') => {
    const ac = f.aircraft;
    const space = cabin === 'J' ? (ac.body === 'wide' ? 2.9 : 1.5) : cabin === 'W' ? 1.6 : 1;
    return Math.round((25 + f.dist * ac.co2 * space) / 5) * 5;
  };
  NB.fmtCO2 = (kg) => (kg < 1000 ? `${kg} kg` : `${(kg / 1000).toFixed(1)} t`);

  /* ---------- flight search ---------- */
  NB.searchFlights = (fromCode, toCode, dateStr) => {
    const A = NB.airports[fromCode], B = NB.airports[toCode];
    const dist = NB.distanceKm(A, B);
    const brg = NB.bearing(A, B);
    const eastbound = brg < 180;
    const rnd = NB.rng(NB.hash(fromCode + toCode + dateStr));
    const all = Object.values(NB.aircraft);
    let fleet;
    if (dist < 2200) fleet = all.filter((a) => a.body === 'narrow');
    else if (dist < 5600) fleet = [NB.aircraft.A21N, NB.aircraft.B789, NB.aircraft.A359];
    else fleet = all.filter((a) => a.body === 'wide');
    fleet = fleet.filter((a) => a.range >= dist * 1.04);
    if (!fleet.length) fleet = [NB.aircraft.A359];

    const slots = dist > 7000
      ? [[8, 10], [11, 35], [14, 5], [19, 50], [22, 40]]
      : [[6, 40], [9, 15], [12, 50], [16, 5], [19, 30]];
    const count = 4 + (rnd() > 0.45 ? 1 : 0);
    const off = Math.floor(rnd() * fleet.length);
    const levels = eastbound ? [350, 370, 390, 410] : [340, 360, 380, 400];
    // Flight numbers already given out in this search: a route never flies two departures
    // on the same day under one number.
    const usedNumbers = new Set();

    return slots.slice(0, count).map((s, i) => {
      const ac = fleet[(i + off) % fleet.length];
      const wind = eastbound ? 0.94 : 1.07;
      const blockMin = Math.round((dist / ac.cruiseKmh * 60 * wind + 30 + rnd() * 12) / 5) * 5;
      const dep = NB.zonedDate(dateStr, s[0], s[1] + Math.floor(rnd() * 3) * 5, A.tz);
      const arr = new Date(dep.getTime() + blockMin * 60000);
      const base = 59 + dist * 0.078;
      const mult = 0.86 + rnd() * 0.38 + (s[0] >= 17 ? 0.05 : 0);
      const fares = {};
      ac.cabins.forEach((c) => { fares[c.id] = Math.round((base * mult * c.fareMult) / 10) * 10 - 1; });
      let fl = dist < 900 ? (eastbound ? 330 : 320) : levels[Math.floor(rnd() * 3)];
      fl = Math.min(fl, Math.floor(ac.ceiling / 1000 / 2) * 20 + (eastbound ? -10 : 0));
      // Draw a number from 100 to 979. If an earlier flight today already has it, take the
      // next free one up (979 wraps to 100) instead of drawing again: drawing would use up
      // random numbers and change every later flight, and this way only the clash changes.
      let num = 100 + Math.floor(rnd() * 880);
      while (usedNumbers.has(num)) num = num === 979 ? 100 : num + 1;
      usedNumbers.add(num);
      return {
        id: `${fromCode}${toCode}${dateStr}${i}`,
        number: `NX ${num}`,
        aircraft: ac, from: A, to: B, dateStr,
        dep, arr, blockMin, dist, bearing: brg, eastbound,
        fl, fares,
        left: Object.fromEntries(ac.cabins.map((c) => [c.id, 3 + Math.floor(rnd() * 14)])),
        dayDiff: dayDiff(dep, A.tz, arr, B.tz),
      };
    });
  };
  /* ---------- can it still be booked? ----------
     Online booking closes this many minutes before departure. Search results are
     generated for the whole day, so a search for today also returns flights that
     have already left; these helpers decide which ones are still on sale. */
  NB.bookingCutoffMin = 60;
  /** True if flight f can still be booked at `now` (a Date; defaults to the current time). */
  NB.isBookable = (f, now = new Date()) => f.dep.getTime() - now.getTime() >= NB.bookingCutoffMin * 60000;
  /** Today's date (YYYY-MM-DD) at airport `code`, at `now`. A search date is the local
      departure date at the origin, so "today" has to be read there too: at 6 pm in New
      York it is already tomorrow in Tokyo, and tonight's JFK flights are still on sale. */
  NB.todayAt = (code, now = new Date()) => NB.fmtDay(now, NB.airports[code].tz);
  /** Lowest fare across the flights that can still be booked at `now`, or null if none can. */
  NB.lowestOpenFare = (flights, now = new Date()) => {
    const open = flights.filter((f) => NB.isBookable(f, now));
    return open.length ? Math.min(...open.map((f) => Math.min(...Object.values(f.fares)))) : null;
  };
  /** Boarding starts this many minutes before departure (shown on the pass, the printout and the calendar event). */
  NB.boardingMin = 40;
  /** When boarding starts for flight f. */
  NB.boardingTime = (f) => new Date(f.dep.getTime() - NB.boardingMin * 60000);
  function dayDiff(d1, tz1, d2, tz2) {
    const a = new Date(NB.fmtDay(d1, tz1)), b = new Date(NB.fmtDay(d2, tz2));
    return Math.round((b - a) / 86400000);
  }

  /* ---------- seat map ----------
     Produces geometry (metres, nose at y=0, centreline x=0) for every seat. */
  NB.buildSeatMap = (ac, flight) => {
    const rnd = NB.rng(NB.hash(flight.id + ac.id + 'seats'));
    const L = ac.length, fw = ac.fusW;
    const wi = fw * 0.86;
    const start = fw * 1.55 + 2.4;
    const end = L * 0.785;

    const items = [];
    ac.cabins.forEach((c, ci) => {
      if (ci > 0) items.push({ t: 'gap', len: 2.6, galley: true, door: true });
      for (let r = c.rows[0]; r <= c.rows[1]; r++) {
        if (c.skip && c.skip.includes(r)) continue;
        const exit = !!(c.exits && c.exits.includes(r) && r !== c.rows[0]);
        if (exit) items.push({ t: 'gap', len: 1.2, door: true });
        items.push({ t: 'row', c, num: r, exit: exit || (c.exits && c.exits.includes(r)) });
      }
    });
    const natural = items.reduce((s, it) => s + (it.t === 'gap' ? it.len : it.c.pitch), 0);
    let k = (end - start) / natural;
    let y = start;
    if (k > 1.12) { y += ((end - start) - natural * 1.12) / 2; k = 1.12; }

    const map = { wi, start, end, rows: [], doors: [start - 1.4], galleys: [{ y0: start - 2.3, y1: start - 0.3 }], cabins: [], seats: {} };
    let cur = null;
    items.forEach((it) => {
      if (it.t === 'gap') {
        const len = it.len * k;
        if (it.door) map.doors.push(y + len / 2);
        if (it.galley) map.galleys.push({ y0: y + 0.25, y1: y + len - 0.25 });
        y += len;
        return;
      }
      const c = it.c;
      const pitch = c.pitch * k;
      if (!cur || cur.id !== c.id) {
        cur = { id: c.id, name: c.name, cfg: NB.cfgString(c), y0: y, y1: y, first: it.num, aisles: [] };
        map.cabins.push(cur);
      }
      const groups = c.layout.split('|');
      const nSeats = groups.join('').length;
      const aisleW = c.id === 'J' ? wi * 0.13 : Math.max(0.42, wi * 0.085);
      const slotW = (wi - (groups.length - 1) * aisleW) / nSeats;
      const cy = y + pitch / 2;
      const row = { num: it.num, y: cy, pitch, cabin: c.id, exit: it.exit, seats: [] };
      const firstOfCabin = it.num === c.rows[0];
      const rowsIntoCabin = it.num - c.rows[0];
      let x = -wi / 2;
      groups.forEach((g, gi) => {
        for (let si = 0; si < g.length; si++) {
          const letter = g[si];
          const window = (gi === 0 && si === 0) || (gi === groups.length - 1 && si === g.length - 1);
          const aisle = (si === g.length - 1 && gi < groups.length - 1) || (si === 0 && gi > 0);
          const type = window ? 'Window' : aisle ? 'Aisle' : 'Middle';
          const extra = c.id !== 'J' && (it.exit || firstOfCabin);
          const prem = c.id !== 'Y';
          let price = 0, tier = 'Standard';
          if (c.id === 'Y') {
            if (extra) { price = 59; tier = 'Extra legroom'; }
            else if (rowsIntoCabin < 5) { price = 29; tier = 'Preferred'; }
            else if (type !== 'Middle') { price = 15; tier = 'Standard'; }
          } else tier = c.id === 'J' ? 'Suite' : 'Premium';
          const fullness = c.id === 'J' ? 0.34 : c.id === 'W' ? 0.42 : 0.48 + (type === 'Middle' ? -0.12 : 0.08);
          const seat = {
            id: `${it.num}${letter}`, row: it.num, letter, cabin: c.id, cabinName: c.name,
            x: x + slotW / 2, y: cy,
            w: slotW * (c.id === 'J' ? 0.72 : 0.84),
            l: pitch * (c.id === 'J' ? 0.8 : c.id === 'W' ? 0.7 : 0.66),
            type, extra, prem, price, tier,
            taken: rnd() < fullness,
            exitRow: it.exit,
          };
          row.seats.push(seat);
          map.seats[seat.id] = seat;
          x += slotW;
        }
        if (gi < groups.length - 1) {
          if (firstOfCabin) cur.aisles.push(x + aisleW / 2);
          x += aisleW;
        }
      });
      map.rows.push(row);
      y += pitch;
      cur.y1 = y;
    });
    map.doors.push(y + 1.2);
    map.galleys.push({ y0: y + 0.3, y1: Math.min(y + 2.6, L * 0.86) });
    return map;
  };

  /** Boarding group from seat. */
  NB.boardingGroup = (seat) => {
    if (!seat) return '—';
    if (seat.cabin === 'J') return '1';
    if (seat.cabin === 'W') return '2';
    if (seat.extra) return '3';
    return seat.type === 'Window' ? '4' : seat.row % 2 ? '5' : '4';
  };
})();
