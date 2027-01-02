/* Tests for js/data.js. Open tests/index.html in a browser to run them. */
const AP = NB.airports;

/* ---------- seeding ---------- */
test('hash is 32-bit FNV-1a and depends on order', () => {
  assert.equal(NB.hash(''), 2166136261);
  assert.equal(NB.hash('a'), 0xe40c292c);
  assert.ok(NB.hash('JFKLHR') !== NB.hash('LHRJFK'), 'swapping the airports changes the hash');
});

test('rng repeats for the same seed and stays in [0, 1)', () => {
  const a = NB.rng(42), b = NB.rng(42);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b(), `value ${i}`);
    assert.ok(x >= 0 && x < 1, `value ${i} is in range`);
  }
  assert.ok(NB.rng(1)() !== NB.rng(2)(), 'different seeds give different values');
});

/* ---------- geography ---------- */
test('distance and heading from New York to London', () => {
  assert.near(NB.distanceKm(AP.JFK, AP.LHR), 5540, 15);
  assert.near(NB.bearing(AP.JFK, AP.LHR), 51, 1);
  assert.near(NB.distanceKm(AP.LHR, AP.JFK), NB.distanceKm(AP.JFK, AP.LHR), 1e-6, 'same distance both ways');
  assert.equal(NB.distanceKm(AP.SYD, AP.SYD), 0);
  assert.equal(NB.compass(51), 'NE');
});

test('great-circle points run from one airport to the other', () => {
  const pts = NB.gcPoints(AP.SFO, AP.HND, 10);
  assert.equal(pts.length, 11);
  assert.near(pts[0].lat, AP.SFO.lat, 1e-6);
  assert.near(pts[0].lon, AP.SFO.lon, 1e-6);
  assert.near(pts[10].lat, AP.HND.lat, 1e-6);
  assert.near(pts[10].lon, AP.HND.lon, 1e-6);
  assert.ok(Math.max(...pts.map((p) => p.lat)) > 45, 'the route curves north over the Pacific');
});

test('compass points round to the nearest of the eight', () => {
  const at = (deg) => NB.compass(deg);
  assert.equal([0, 45, 90, 135, 180, 225, 270, 315].map(at).join(' '), 'N NE E SE S SW W NW');
  assert.equal(at(22), 'N', '22° is still nearer north');
  assert.equal(at(23), 'NE', '23° is nearer north-east');
  assert.equal(at(337), 'NW');
  assert.equal(at(338), 'N', 'wraps round past 337.5°');
  assert.equal(at(359.9), 'N');
});

/* ---------- time zones ---------- */
test('time-zone offsets follow daylight saving', () => {
  assert.equal(NB.tzOffsetMin('Europe/London', new Date('2026-01-15T12:00:00Z')), 0);
  assert.equal(NB.tzOffsetMin('Europe/London', new Date('2026-07-15T12:00:00Z')), 60);
  assert.equal(NB.tzOffsetMin('America/New_York', new Date('2026-01-15T12:00:00Z')), -300);
  assert.equal(NB.tzOffsetMin('Asia/Kolkata', new Date('2026-01-15T12:00:00Z')), 330);
});

test('isDay accepts real calendar days only', () => {
  ['2026-12-22', '2028-02-29', '2026-04-30', '2026-12-31', '2027-01-01'].forEach((d) => assert.ok(NB.isDay(d), d));
  // JavaScript would quietly turn the first three into 1 March, 2 March and 1 May
  ['2027-02-29', '2027-02-30', '2026-04-31', '2026-13-01', '2026-12-32', '2026-00-10', '2026-12-00',
    '2026-1-05', '26-12-22', '2026-12-22T10:00', ' 2026-12-22', '', null, undefined, 20261222]
    .forEach((d) => assert.ok(!NB.isDay(d), `rejects ${JSON.stringify(d)}`));
});

test('local wall-clock times become the right instant', () => {
  assert.equal(NB.zonedDate('2026-12-22', 6, 40, 'America/New_York').toISOString(), '2026-12-22T11:40:00.000Z');
  assert.equal(NB.zonedDate('2026-07-01', 9, 0, 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  assert.equal(NB.zonedDate('2026-12-22', 8, 10, 'Asia/Tokyo').toISOString(), '2026-12-21T23:10:00.000Z');
});

test('local times are right on the days the clocks change', () => {
  // US clocks go forward at 02:00 on 8 March 2026; Sydney's go back at 03:00 on 5 April and forward at 02:00 on 4 October.
  assert.equal(NB.zonedDate('2026-03-08', 6, 40, 'America/New_York').toISOString(), '2026-03-08T10:40:00.000Z', 'New York, morning after the change');
  assert.equal(NB.zonedDate('2026-03-08', 9, 15, 'America/Los_Angeles').toISOString(), '2026-03-08T16:15:00.000Z', 'Los Angeles, morning after the change');
  assert.equal(NB.zonedDate('2026-04-05', 1, 30, 'Australia/Sydney').toISOString(), '2026-04-04T14:30:00.000Z', 'Sydney, before the clocks go back');
  assert.equal(NB.zonedDate('2026-10-04', 1, 30, 'Australia/Sydney').toISOString(), '2026-10-03T15:30:00.000Z', 'Sydney, before the clocks go forward');
  ['America/New_York', 'America/Los_Angeles', 'America/Chicago'].forEach((tz) => {
    for (let h = 3; h < 24; h++) assert.equal(NB.fmtTime(NB.zonedDate('2026-03-08', h, 40, tz), tz), `${String(h).padStart(2, '0')}:40`, `${tz} ${h}:40`);
  });
  const deps = NB.searchFlights('JFK', 'LHR', '2026-03-08').map((f) => NB.fmtTime(f.dep, 'America/New_York'));
  assert.ok(deps[0] < '07:00', `the first JFK departure keeps its 06:40-06:50 slot, got ${deps[0]}`);
});

test('times and durations are formatted for display', () => {
  const d = new Date('2026-12-22T11:40:00Z');
  assert.equal(NB.fmtTime(d, 'America/New_York'), '06:40');
  assert.equal(NB.fmtTime(d, 'Asia/Tokyo'), '20:40');
  assert.equal(NB.fmtDay(d, 'Asia/Tokyo'), '2026-12-22');
  assert.equal(NB.fmtDur(380), '6h 20m');
  assert.equal(NB.fmtDur(65), '1h 05m');
  assert.equal(NB.money(1234.4), '$1,234');
});

test('clock change on arrival, including across the date line', () => {
  const trip = (from, to, arr) => ({ from: AP[from], to: AP[to], arr: new Date(arr) });
  assert.equal(NB.timeShift(trip('JFK', 'LHR', '2026-12-22T18:00:00Z')), 5);
  assert.equal(NB.timeShift(trip('LHR', 'JFK', '2026-12-22T14:20:00Z')), -5);
  assert.equal(NB.timeShift(trip('JFK', 'LHR', '2026-03-15T12:00:00Z')), 4, 'US clocks change three weeks before the UK');
  assert.equal(NB.timeShift(trip('SFO', 'HND', '2026-12-23T14:25:00Z')), 17);
  assert.equal(NB.bodyShift(17), -7, '17 hours ahead feels like 7 hours back');
  assert.equal(NB.bodyShift(-17), 7);
  assert.equal(NB.bodyShift(5), 5);
  assert.equal(NB.bodyShift(0), 0);
});

/* ---------- sun ---------- */
test('sun position matches known values', () => {
  const noon = NB.sunPos(new Date('2026-06-21T12:00:00Z'), 51.5, 0);
  assert.near(noon.el, 61.9, 0.5, 'London midsummer noon elevation');
  assert.near(noon.az, 180, 2, 'London midsummer noon azimuth');
  assert.ok(NB.sunPos(new Date('2026-06-21T00:00:00Z'), 51.5, 0).el < -10, 'below the horizon at midnight');
  assert.ok(NB.sunPos(new Date('2026-03-20T12:00:00Z'), 0, 0).el > 85, 'nearly overhead on the equator at the equinox');
});

test('which side of the plane gets the sun', () => {
  const trip = (from, to, dep, blockMin) => ({ from: AP[from], to: AP[to], dep: new Date(dep), blockMin });
  assert.equal(NB.sunSide(trip('JFK', 'LHR', '2026-12-22T13:00:00Z', 380)).side, 'right', 'winter day, heading east: sun to the south, on the right');
  assert.equal(NB.sunSide(trip('LHR', 'JFK', '2026-12-22T11:00:00Z', 480)).side, 'left', 'winter day, heading west: sun on the left');
  assert.ok(NB.sunSide(trip('JFK', 'LHR', '2026-12-22T23:00:00Z', 380)).night, 'overnight crossing is a night flight');
});

/* ---------- flight search ---------- */
test('the same search always returns the same flights', () => {
  const key = (list) => JSON.stringify(list.map((f) => [f.number, f.aircraft.id, f.dep.getTime(), f.fares]));
  assert.equal(key(NB.searchFlights('JFK', 'LHR', '2026-12-22')), key(NB.searchFlights('JFK', 'LHR', '2026-12-22')));
  assert.ok(key(NB.searchFlights('JFK', 'LHR', '2026-12-23')) !== key(NB.searchFlights('JFK', 'LHR', '2026-12-22')), 'another day gives other flights');
});

test('every flight in a search makes sense', () => {
  [['JFK', 'LHR'], ['ORD', 'MIA'], ['DXB', 'SYD'], ['SFO', 'HND']].forEach(([a, b]) => {
    const list = NB.searchFlights(a, b, '2026-12-22');
    assert.ok(list.length === 4 || list.length === 5, `${a}-${b}: 4 or 5 flights`);
    list.forEach((f, i) => {
      const name = `${a}-${b} ${f.number}`;
      assert.equal(f.arr - f.dep, f.blockMin * 60000, `${name}: arrival is departure plus block time`);
      assert.equal(NB.fmtDay(f.dep, f.from.tz), '2026-12-22', `${name}: departs on the searched local date`);
      assert.ok(f.aircraft.range >= f.dist, `${name}: ${f.aircraft.id} has the range`);
      if (i) assert.ok(f.dep > list[i - 1].dep, `${name}: listed in departure order`);
      const fares = f.aircraft.cabins.map((c) => f.fares[c.id]);
      for (let k = 1; k < fares.length; k++) assert.ok(fares[k] < fares[k - 1], `${name}: each cabin costs less than the one in front`);
    });
  });
});

test('no two flights in a search share a flight number', () => {
  // Every route for 60 days: about 1 search in 100 used to repeat a number.
  const codes = Object.keys(AP);
  const start = Date.UTC(2027, 0, 1);
  let searches = 0;
  for (let d = 0; d < 60; d++) {
    const date = new Date(start + d * 86400000).toISOString().slice(0, 10);
    codes.forEach((a) => codes.forEach((b) => {
      if (a === b) return;
      const numbers = NB.searchFlights(a, b, date).map((f) => f.number);
      assert.equal(new Set(numbers).size, numbers.length, `${a}-${b} ${date}: ${numbers.join(', ')}`);
      searches++;
    }));
  }
  assert.ok(searches > 10000, `checked ${searches} searches`);
});

test('a search with no clash keeps the flight numbers it always had', () => {
  // Saved trips and shared links find a flight by its number, so the fix must only
  // touch the flights that clashed. These were the numbers before it.
  const numbers = (a, b, date) => NB.searchFlights(a, b, date).map((f) => f.number).join(', ');
  assert.equal(numbers('JFK', 'HKG', '2027-01-01'), 'NX 598, NX 562, NX 813, NX 347, NX 599', 'only the repeated NX 598 moves, to NX 599');
  assert.equal(numbers('ORD', 'SYD', '2027-01-01'), 'NX 522, NX 470, NX 471, NX 674', 'the second NX 470 becomes NX 471');
  const before = NB.searchFlights('JFK', 'LHR', '2026-12-22');
  assert.equal(new Set(before.map((f) => f.number)).size, before.length, 'JFK-LHR on 22 Dec had no clash');
});

test('short routes get narrow-bodies and long-haul gets wide-bodies', () => {
  assert.ok(NB.searchFlights('ORD', 'MIA', '2026-12-22').every((f) => f.aircraft.body === 'narrow'));
  assert.ok(NB.searchFlights('DXB', 'SYD', '2026-12-22').every((f) => f.aircraft.body === 'wide'));
});

test('arrival day: +1 when you land on a later local date, across the date line too', () => {
  const day = (f) => NB.fmtDay(f.arr, f.to.tz);
  const jfk = NB.searchFlights('JFK', 'LHR', '2026-12-22');
  jfk.forEach((f) => assert.equal(f.dayDiff, day(f) === '2026-12-23' ? 1 : 0, `JFK-LHR ${f.number} lands ${day(f)}`));
  assert.ok(jfk.some((f) => f.dayDiff === 0) && jfk.some((f) => f.dayDiff === 1), 'morning flights land the same day, later ones the next');
  assert.ok(NB.searchFlights('SFO', 'HND', '2026-12-22').every((f) => f.dayDiff === 1), 'westward over the Pacific: Tokyo is a day ahead');
  assert.ok(NB.searchFlights('HND', 'SFO', '2026-12-22').every((f) => f.dayDiff === 0), 'eastward over the date line: you land on the date you left');
  assert.ok(NB.searchFlights('LHR', 'JFK', '2026-12-22').every((f) => f.dayDiff === 0), 'westward over the Atlantic: same day');
});

test('boarding starts 40 minutes before departure', () => {
  const f = { dep: new Date('2026-12-22T11:40:00Z') };
  assert.equal(NB.boardingMin, 40);
  assert.equal(NB.boardingTime(f).toISOString(), '2026-12-22T11:00:00.000Z');
  assert.equal(f.dep.toISOString(), '2026-12-22T11:40:00.000Z', 'the flight itself is left alone');
});

/* ---------- booking cut-off ---------- */
test('booking closes 60 minutes before departure', () => {
  const f = { dep: new Date('2026-12-22T12:00:00Z') };
  assert.equal(NB.bookingCutoffMin, 60);
  assert.ok(NB.isBookable(f, new Date('2026-12-21T12:00:00Z')), 'a day before: open');
  assert.ok(NB.isBookable(f, new Date('2026-12-22T11:00:00Z')), 'exactly 60 minutes before: still open');
  assert.ok(!NB.isBookable(f, new Date('2026-12-22T11:00:01Z')), 'just under 60 minutes before: closed');
  assert.ok(!NB.isBookable(f, new Date('2026-12-22T11:40:00Z')), '20 minutes before: closed');
  assert.ok(!NB.isBookable(f, new Date('2026-12-22T15:00:00Z')), 'after departure: closed');
});

test('a search for today keeps only the flights still on sale', () => {
  const list = NB.searchFlights('JFK', 'LHR', '2026-12-22');
  const mid = new Date((list[1].dep.getTime() + list[2].dep.getTime()) / 2); // between the 2nd and 3rd departures
  const open = list.filter((f) => NB.isBookable(f, mid));
  assert.ok(open.length > 0 && open.length < list.length, 'some flights have left, some haven\'t');
  assert.ok(open.every((f) => f.dep - mid >= 60 * 60000), 'every open flight leaves at least an hour later');
  const night = new Date(list[list.length - 1].dep.getTime() + 3600000);
  assert.equal(list.filter((f) => NB.isBookable(f, night)).length, 0, 'late at night nothing is left');
});

test('today is the date at the departure airport, not on this computer', () => {
  const now = new Date('2026-12-27T23:00:00Z'); // 6 pm in New York, 11 pm in London, 8 am next day in Tokyo
  assert.equal(NB.todayAt('JFK', now), '2026-12-27');
  assert.equal(NB.todayAt('LHR', now), '2026-12-27');
  assert.equal(NB.todayAt('HND', now), '2026-12-28');
  assert.equal(NB.todayAt('SYD', now), '2026-12-28');
  assert.equal(NB.todayAt('LAX', new Date('2026-12-28T07:59:00Z')), '2026-12-27', 'a minute before midnight in Los Angeles');
  assert.equal(NB.todayAt('LAX', new Date('2026-12-28T08:00:00Z')), '2026-12-28', 'midnight in Los Angeles');
  assert.equal(NB.todayAt('JFK', new Date('2026-03-08T04:59:00Z')), '2026-03-07', 'the night the clocks go forward');
  assert.equal(NB.todayAt('JFK', new Date('2026-03-08T05:00:00Z')), '2026-03-08');
});

test('a traveller far ahead of the origin can still book its flights tonight', () => {
  // At 6 pm in New York it is already 28 December in Tokyo. Reading "today" in Tokyo
  // would hide the evening's JFK departures; reading it at JFK keeps them on sale.
  const now = new Date('2026-12-27T23:00:00Z');
  const today = NB.todayAt('JFK', now);
  const open = NB.searchFlights('JFK', 'LHR', today).filter((f) => NB.isBookable(f, now));
  assert.ok(open.length > 0, 'an evening flight is still on sale');
  assert.ok(open.every((f) => NB.fmtDay(f.dep, 'America/New_York') === '2026-12-27'), 'and it leaves on 27 December, New York time');
});

test('lowest open fare ignores flights that have closed', () => {
  const fl = (dep, ...fares) => ({ dep: new Date(dep), fares: Object.fromEntries(fares.map((v, i) => ['JWY'[i], v])) });
  const list = [fl('2026-12-22T08:00:00Z', 900, 199), fl('2026-12-22T15:00:00Z', 1200, 349), fl('2026-12-22T19:00:00Z', 1100, 299)];
  assert.equal(NB.lowestOpenFare(list, new Date('2026-12-22T06:00:00Z')), 199, 'all open: the cheapest of all');
  assert.equal(NB.lowestOpenFare(list, new Date('2026-12-22T09:00:00Z')), 299, 'the $199 flight has left');
  assert.equal(NB.lowestOpenFare(list, new Date('2026-12-22T18:30:00Z')), null, 'none left');
  assert.equal(NB.lowestOpenFare([], new Date('2026-12-22T06:00:00Z')), null, 'no flights at all');
});

/* ---------- seat maps ---------- */
test('seat maps have every seat exactly once, with windows on the walls', () => {
  Object.values(NB.aircraft).forEach((ac) => {
    const map = NB.buildSeatMap(ac, { id: 'TEST' });
    const seats = map.rows.flatMap((r) => r.seats);
    assert.equal(seats.length, NB.seatCount(ac), `${ac.id}: seat count`);
    assert.equal(new Set(seats.map((s) => s.id)).size, seats.length, `${ac.id}: seat ids are unique`);
    map.rows.forEach((r, i) => {
      assert.equal(r.seats[0].type, 'Window', `${ac.id} row ${r.num}: left wall seat`);
      assert.equal(r.seats[r.seats.length - 1].type, 'Window', `${ac.id} row ${r.num}: right wall seat`);
      if (i) assert.ok(r.y > map.rows[i - 1].y, `${ac.id} row ${r.num}: behind the row in front`);
    });
    assert.ok(seats.every((s) => Math.abs(s.x) < ac.fusW / 2), `${ac.id}: every seat fits inside the fuselage`);
  });
  assert.ok(!NB.buildSeatMap(NB.aircraft.A21N, { id: 'TEST' }).rows.some((r) => r.num === 13), 'A321neo has no row 13');
});

test('seat counts per aircraft, and layouts as in the README\'s aircraft table', () => {
  const table = { A220: [127, '2-2 2-3'], A21N: [190, '2-2 3-3'], B789: [290, '1-2-1 2-3-2 3-3-3'], A359: [314, '1-2-1 2-4-2 3-3-3'], B77W: [378, '1-2-1 3-4-3'] };
  assert.equal(Object.keys(NB.aircraft).join(), Object.keys(table).join(), 'every aircraft is in the table');
  Object.entries(table).forEach(([id, [seats, layouts]]) => {
    assert.equal(NB.seatCount(NB.aircraft[id]), seats, `${id}: seats`);
    assert.equal(NB.aircraft[id].cabins.map(NB.cfgString).join(' '), layouts, `${id}: layouts`);
  });
});

test('seat prices: extra legroom $59, the next rows $29, window and aisle $15, middle free', () => {
  const rows = Object.fromEntries(NB.buildSeatMap(NB.aircraft.A21N, { id: 'TEST' }).rows.map((r) => [r.num, r.seats]));
  const prices = (n) => rows[n].map((s) => s.price).join(' ');
  assert.equal(prices(1), '0 0 0 0', 'business seats have no seat fee');
  assert.ok(rows[1].every((s) => s.tier === 'Suite'), 'business seats are suites');
  assert.equal(prices(7), '59 59 59 59 59 59', 'first economy row: extra legroom, middle seats too');
  assert.equal(prices(8), '29 29 29 29 29 29', 'the rows just behind it are preferred');
  assert.equal(prices(11), '29 29 29 29 29 29', 'up to 4 rows behind the first');
  assert.equal(prices(12), '59 59 59 59 59 59', 'exit row');
  assert.ok(rows[12].every((s) => s.extra && s.exitRow && s.tier === 'Extra legroom'), 'exit row seats are marked extra legroom');
  assert.equal(prices(14), '15 0 15 15 0 15', 'A, C, D and F (window and aisle) are $15; B and E (middle) are free');
  assert.equal(prices(36), '15 0 15 15 0 15', 'the last row');
  const w = Object.values(NB.buildSeatMap(NB.aircraft.B789, { id: 'TEST' }).seats).filter((s) => s.cabin === 'W');
  assert.ok(w.every((s) => s.price === 0 && s.tier === 'Premium'), 'premium economy seats have no seat fee');
  assert.ok(w.filter((s) => s.extra).every((s) => s.row === 20), 'only its first row is marked extra legroom');
});

test('boarding groups go front cabins first', () => {
  const seats = Object.values(NB.buildSeatMap(NB.aircraft.B789, { id: 'TEST' }).seats);
  assert.ok(seats.filter((s) => s.cabin === 'J').every((s) => NB.boardingGroup(s) === '1'), 'business boards in group 1');
  assert.ok(seats.filter((s) => s.cabin === 'W').every((s) => NB.boardingGroup(s) === '2'), 'premium economy boards in group 2');
  assert.ok(seats.filter((s) => s.cabin === 'Y').every((s) => +NB.boardingGroup(s) >= 3), 'economy boards from group 3');
  assert.equal(NB.boardingGroup(null), '—');
});

/* ---------- checked bags ---------- */
test('bag fees: economy pays for every bag, $35 then $45', () => {
  assert.equal(NB.bagFee('Y', 0), 0, 'no bags');
  assert.equal(NB.bagFee('Y', 1), 35, 'first bag');
  assert.equal(NB.bagFee('Y', 2), 80, 'second bag is $45');
  assert.equal(NB.bagFee('Y', 3), 125, 'third bag is $45');
});

test('bag fees: premium cabins include 2 bags, then $45 each', () => {
  ['W', 'J'].forEach((id) => {
    assert.equal(NB.bagFee(id, 0), 0, `${id}: no bags`);
    assert.equal(NB.bagFee(id, 1), 0, `${id}: one bag is included`);
    assert.equal(NB.bagFee(id, 2), 0, `${id}: two bags are included`);
    assert.equal(NB.bagFee(id, 3), 45, `${id}: the third bag is $45`);
  });
});

test('the bag note says what is included and what extra bags cost', () => {
  assert.equal(NB.bagNote('Y', 'Economy'), 'First bag $35, then $45 each');
  assert.equal(NB.bagNote('W', 'Premium Economy'), '2 included with Premium Economy, then $45 each');
  assert.equal(NB.bagNote('J', 'Business'), '2 included with Business, then $45 each');
});

test('bags start at what the cabin includes, so nothing paid is pre-selected', () => {
  assert.equal(NB.defaultBags('Y'), 0, 'economy starts with no bags');
  assert.equal(NB.defaultBags('W'), 2, 'premium economy starts with its 2 included bags');
  assert.equal(NB.defaultBags('J'), 2, 'business starts with its 2 included bags');
  assert.equal(NB.defaultBags('?'), 0, 'an unknown cabin includes nothing');
  ['Y', 'W', 'J'].forEach((id) => assert.equal(NB.bagFee(id, NB.defaultBags(id)), 0, `${id}: the starting bags are free`));
});

test('bag counts stay whole and between 0 and the limit', () => {
  assert.equal(NB.bagMax, 3);
  [[-1, 0], [0, 0], [2, 2], [3, 3], [4, 3], [1.6, 2], ['2', 2], [NaN, 0], [undefined, 0]]
    .forEach(([n, want]) => assert.equal(NB.clampBags(n), want, String(n)));
});

test('the label beside the stepper says what the bags cost', () => {
  assert.equal(NB.bagFeeLabel('Y', 0), 'No bags');
  assert.equal(NB.bagFeeLabel('Y', 1), '+$35');
  assert.equal(NB.bagFeeLabel('Y', 2), '+$80');
  assert.equal(NB.bagFeeLabel('J', 2), 'Included');
  assert.equal(NB.bagFeeLabel('W', 3), '+$45');
});

test('the review line says which bags are paid and which are included', () => {
  assert.equal(NB.bagSummary('Y', 0), 'No checked bags');
  assert.equal(NB.bagSummary('Y', 1), '1 bag ($35)');
  assert.equal(NB.bagSummary('Y', 3), '3 bags ($125)');
  assert.equal(NB.bagSummary('J', 1), '1 bag (included)');
  assert.equal(NB.bagSummary('J', 2), '2 bags (included)');
  assert.equal(NB.bagSummary('W', 3), '3 bags (2 included, +$45)');
  // The money in the line always matches what the price breakdown charges.
  ['Y', 'W', 'J'].forEach((id) => [0, 1, 2, 3].forEach((n) => {
    const fee = NB.priceBreakdown(1000, id, null, n).bagFee;
    if (fee) assert.ok(NB.bagSummary(id, n).includes(NB.money(fee)), `${id} ${n}: shows ${NB.money(fee)}`);
  }));
});

test('every cabin perk that mentions bags matches the bag allowance', () => {
  let checked = 0;
  Object.values(NB.aircraft).forEach((ac) => ac.cabins.forEach((c) => {
    assert.ok(c.id in NB.bagsIncluded, `${ac.id} ${c.name}: has a bag allowance`);
    c.perks.forEach((perk) => {
      const m = /(\d+) bags?/i.exec(perk);
      if (!m) return;
      checked++;
      assert.equal(+m[1], NB.bagsIncluded[c.id], `${ac.id} ${c.name}: perk "${perk}"`);
    });
  }));
  assert.ok(checked > 0, 'at least one cabin advertises bags, so this test is checking something');
});

/* ---------- CO₂ ---------- */
test('CO₂ estimate grows with distance and cabin space', () => {
  const trip = (id, dist) => ({ aircraft: NB.aircraft[id], dist });
  assert.equal(NB.co2(trip('B789', 5540)), 430, '25 kg plus 5,540 km × 0.073, to the nearest 5 kg');
  assert.ok(NB.co2(trip('B789', 11080)) > NB.co2(trip('B789', 5540)), 'longer flights emit more');
  assert.ok(NB.co2(trip('B789', 5540), 'J') > NB.co2(trip('B789', 5540), 'W'), 'business is more than premium economy');
  assert.ok(NB.co2(trip('B789', 5540), 'W') > NB.co2(trip('B789', 5540), 'Y'), 'premium economy is more than economy');
  assert.ok(NB.co2(trip('A21N', 2000), 'J') < NB.co2(trip('B789', 2000), 'J'), 'recliner business takes less space than lie-flat');
  assert.equal(NB.fmtCO2(430), '430 kg');
  assert.equal(NB.fmtCO2(1234), '1.2 t');
});

/* ---------- price breakdown ---------- */
test('price breakdown: fare, seat, bags and taxes add up to the total', () => {
  const p = NB.priceBreakdown(499, 'Y', { price: 59 }, 2);
  assert.equal(p.seatFee, 59);
  assert.equal(p.bagFee, 80, '$35 + $45 in economy');
  assert.equal(p.taxes, 93, '11% of $499 is $54.89, plus $38, rounded');
  assert.equal(p.total, 499 + 59 + 80 + 93);
});

test('price breakdown: no seat chosen yet and included bags cost nothing', () => {
  const p = NB.priceBreakdown(1899, 'J', null, 2);
  assert.equal(p.seatFee, 0, 'no seat yet');
  assert.equal(p.bagFee, 0, 'business includes 2 bags');
  assert.equal(p.total, 1899 + p.taxes);
});

test('price breakdown: the receipt adds up for every flight, cabin, seat tier and bag count', () => {
  let checked = 0;
  [['JFK', 'LHR'], ['SFO', 'HND'], ['ORD', 'LAX']].forEach(([from, to]) => {
    if (!NB.airports[from] || !NB.airports[to]) return;
    NB.searchFlights(from, to, '2026-12-22').forEach((f) => {
      const map = NB.buildSeatMap(f.aircraft, f);
      map.cabins.forEach((c) => {
        const seats = map.rows.flatMap((r) => r.seats).filter((s) => s.cabin === c.id);
        const tiers = [...new Map(seats.map((s) => [s.price, s])).values()]; // one seat per price
        tiers.forEach((seat) => [0, 1, 2, 3].forEach((bags) => {
          const p = NB.priceBreakdown(f.fares[c.id], c.id, seat, bags);
          ['fare', 'seatFee', 'bagFee', 'taxes'].forEach((k) => assert.ok(Number.isInteger(p[k]), `${f.id} ${c.id}: ${k} is whole dollars`));
          assert.equal(p.total, p.fare + p.seatFee + p.bagFee + p.taxes, `${f.id} ${c.id}: total is the sum of the rows`);
          assert.ok(p.total >= f.fares[c.id], `${f.id} ${c.id}: never less than the fare advertised`);
          checked++;
        }));
      });
    });
  });
  assert.ok(checked > 100, `checked ${checked} combinations`);
});

/* ---------- passenger details ---------- */
test('names: real passport names pass, in any alphabet', () => {
  ['Ada', 'José', 'Anne-Marie', "O'Brien", 'O’Brien', 'Nguyễn', 'Nguye\u0302\u0303n', 'Mary Jane', 'St. John', 'Zoë', 'Søren', 'Łukasz', '김', 'محمد', 'Ἀλέξανδρος']
    .forEach((n) => assert.equal(NB.nameProblem(n), null, n));
});

test('names: empty, too long, digits and symbols are caught with a reason', () => {
  assert.equal(NB.nameProblem('', 'first'), 'Enter your first name');
  assert.equal(NB.nameProblem('   ', 'last'), 'Enter your last name');
  assert.equal(NB.nameProblem(undefined, 'last'), 'Enter your last name');
  assert.equal(NB.nameProblem('A'.repeat(NB.nameMax)), null, 'exactly the limit is fine');
  assert.equal(NB.nameProblem('A'.repeat(NB.nameMax + 1)), `Keep it to ${NB.nameMax} characters`);
  ['Ada2', '<b>Ada</b>', 'Ada!', 'ada@example.com', 'Ada_Lovelace', 'Ada\tLovelace\u0000'].forEach((n) =>
    assert.ok(NB.nameProblem(n) && NB.nameProblem(n).startsWith('Letters only'), n));
  ['-', "' .", '\u0301'].forEach((n) => assert.ok(NB.nameProblem(n), `${JSON.stringify(n)} has no letters`));
});

test('names: spaces are trimmed and squeezed before checking and printing', () => {
  assert.equal(NB.cleanName('  Mary    Jane  '), 'Mary Jane');
  assert.equal(NB.cleanName(null), '');
  assert.equal(NB.nameProblem('  Mary    Jane  '), null);
  assert.equal(NB.nameProblem(' ' + 'A'.repeat(NB.nameMax) + '   '), null, 'outer spaces do not count toward the limit');
});

test('email: a plausible address passes, the usual typos do not', () => {
  ['you@example.com', 'a.b+tag@mail.co.uk', ' ada@example.com '].forEach((e) => assert.equal(NB.emailProblem(e), null, e));
  ['', 'you', 'you@example', 'you@@example.com', 'you @example.com', '@example.com', 'you@.com', undefined]
    .forEach((e) => assert.equal(NB.emailProblem(e), 'Enter an email like you@example.com', String(e)));
});

test('details step: every field is checked at once', () => {
  const fine = NB.paxProblems({ first: 'Ada', last: 'Lovelace', email: 'ada@example.com' });
  ['first', 'last', 'email'].forEach((k) => assert.equal(fine[k], null, k));
  const p = NB.paxProblems({ first: '', last: 'L0velace', email: 'ada' });
  assert.equal(p.first, 'Enter your first name');
  assert.ok(p.last.startsWith('Letters only'));
  assert.equal(p.email, 'Enter an email like you@example.com');
});
