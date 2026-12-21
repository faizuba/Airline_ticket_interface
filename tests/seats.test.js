/* Tests for js/seats.js: "Pick the best seat for me" and the arrow keys. */
(() => {
  /* A tiny hand-made cabin, so each test can say exactly which seats are taken.
     Rows 1–2 are Business (A C | D F), rows 10–12 Economy (A B C | D E F).
     `taken` lists seat ids; `extra` and `price` override single seats. */
  function cabinMap({ taken = [], extra = [], price = {} } = {}) {
    const layout = { J: [['A', 'Window', -1.5], ['C', 'Aisle', -0.5], ['D', 'Aisle', 0.5], ['F', 'Window', 1.5]],
      Y: [['A', 'Window', -1.5], ['B', 'Middle', -1], ['C', 'Aisle', -0.5], ['D', 'Aisle', 0.5], ['E', 'Middle', 1], ['F', 'Window', 1.5]] };
    const rows = [[1, 'J'], [2, 'J'], [10, 'Y'], [11, 'Y'], [12, 'Y']].map(([num, cabin]) => ({
      num, cabin,
      seats: layout[cabin].map(([letter, type, x]) => {
        const id = num + letter;
        return { id, row: num, letter, cabin, type, x, taken: taken.includes(id), extra: extra.includes(id), price: price[id] || 0 };
      }),
    }));
    return { rows };
  }
  const ids = (seats) => seats.map((s) => s.id).join(' ');
  const seat = (map, id) => map.rows.flatMap((r) => r.seats).find((s) => s.id === id);

  test('seats: open seats are one cabin only, front to back, without taken ones', () => {
    const map = cabinMap({ taken: ['10A', '10B', '11F'] });
    assert.equal(ids(NB.seats.open(map, 'J')), '1A 1C 1D 1F 2A 2C 2D 2F');
    const y = NB.seats.open(map, 'Y');
    assert.equal(y.length, 15, '18 economy seats minus 3 taken');
    assert.equal(y[0].id, '10C');
    assert.equal(ids(NB.seats.open(map, 'Y', (s) => s.type === 'Window')), '10F 11A 12A 12F');
  });

  test('seats: best seat is a window near the front when nothing else differs', () => {
    assert.equal(NB.seats.best(cabinMap(), 'Y').id, '10A');
    assert.equal(NB.seats.best(cabinMap({ taken: ['10A', '10F'] }), 'Y').id, '11A', 'a window one row back beats an aisle');
  });

  test('seats: extra legroom wins, but a seat fee counts against a seat', () => {
    assert.equal(NB.seats.best(cabinMap({ extra: ['12C'] }), 'Y').id, '12C', 'an extra-legroom aisle beats a plain window');
    const fee = cabinMap({ price: { '10A': 59, '10F': 59 } });
    assert.equal(NB.seats.best(fee, 'Y').id, '11A', 'a free window one row back beats a $59 window');
  });

  test('seats: best seat respects the filter, and is null when nothing is open', () => {
    const aisle = (s) => s.type === 'Aisle';
    assert.equal(NB.seats.best(cabinMap(), 'Y', aisle).id, '10C');
    const all = cabinMap().rows.flatMap((r) => r.seats).map((s) => s.id);
    assert.equal(NB.seats.best(cabinMap({ taken: all }), 'Y'), null);
    assert.equal(NB.seats.best(cabinMap(), 'Y', () => false), null);
  });

  test('seats: arrow keys with no seat chosen start at the first open seat', () => {
    assert.equal(NB.seats.move(cabinMap({ taken: ['10A'] }), 'Y', null, 1, 0).id, '10B');
    assert.equal(NB.seats.move(cabinMap(), 'Y', null, 0, 1, (s) => s.type === 'Aisle').id, '10C');
  });

  test('seats: left and right skip taken seats and stop at the end of the row', () => {
    const map = cabinMap({ taken: ['10B', '10C'] });
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), 1, 0).id, '10D');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10D'), -1, 0).id, '10A');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10F'), 1, 0), null, 'nothing right of the right window');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), -1, 0), null);
  });

  test('seats: up and down go to the closest open seat across, skipping full rows', () => {
    const map = cabinMap({ taken: ['11A', '11B', '11C', '11D', '11E', '11F', '12A'] });
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), 0, 1).id, '12B', 'row 11 is full, 12A is taken: 12B is closest');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '12F'), 0, -1).id, '10F');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '12F'), 0, 1), null, 'no row behind the last one');
  });

  test('seats: up from the first economy row crosses into business', () => {
    const map = cabinMap();
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), 0, -1).id, '2A');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10D'), 0, -1).id, '2D');
  });

  test('seats: arrow keys respect the filter', () => {
    const map = cabinMap();
    const window = (s) => s.type === 'Window';
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), 1, 0, window).id, '10F');
    assert.equal(NB.seats.move(map, 'Y', seat(map, '10A'), 0, 1, window).id, '11A');
  });

  test('seats: the sunny side is the one the sun is on (left = negative x)', () => {
    const map = cabinMap();
    assert.ok(NB.seats.sunny(seat(map, '10A'), 'left'));
    assert.ok(!NB.seats.sunny(seat(map, '10F'), 'left'));
    assert.ok(NB.seats.sunny(seat(map, '10F'), 'right'));
    assert.ok(!NB.seats.sunny(seat(map, '10A'), 'right'));
  });

  test('seats: with the sun on one side, the best seat is a window on the other side', () => {
    assert.equal(NB.seats.best(cabinMap(), 'Y', null, 'left').id, '10F', 'sun on the left: right window');
    assert.equal(NB.seats.best(cabinMap(), 'Y', null, 'right').id, '10A', 'sun on the right: left window');
    assert.equal(NB.seats.best(cabinMap(), 'J', null, 'left').id, '1F', 'business too');
    assert.equal(NB.seats.best(cabinMap({ taken: ['10F', '11F'] }), 'Y', null, 'left').id, '12F', 'two rows back for shade');
  });

  test('seats: shade breaks ties but never buys a much worse seat', () => {
    assert.equal(NB.seats.best(cabinMap({ extra: ['12C'] }), 'Y', null, 'left').id, '12C', 'extra legroom still wins');
    assert.equal(NB.seats.best(cabinMap({ extra: ['10A'] }), 'Y', null, 'left').id, '10A', 'an extra-legroom sunny window beats a plain shady one');
    const shadyOnlyAtBack = cabinMap({ taken: ['10F', '11F', '12F'] });
    assert.equal(NB.seats.best(shadyOnlyAtBack, 'Y', null, 'left').id, '10A', 'no shady window open: the sunny one is still better than an aisle');
  });

  test('seats: night flights and flights where the sun swaps sides pick as before', () => {
    NB.searchFlights('JFK', 'LHR', '2026-12-22').forEach((f) => {
      const map = NB.buildSeatMap(f.aircraft, f);
      map.cabins.forEach((c) => {
        assert.equal(NB.seats.best(map, c.id, null, null).id, NB.seats.best(map, c.id).id, `${f.number} ${c.id}`);
      });
    });
  });

  test('seats: works on every real seat map from a search', () => {
    NB.searchFlights('JFK', 'LHR', '2026-12-22').concat(NB.searchFlights('ORD', 'MIA', '2026-12-22')).forEach((f) => {
      const map = NB.buildSeatMap(f.aircraft, f);
      map.cabins.forEach((c) => {
        const pick = NB.seats.best(map, c.id);
        assert.ok(pick && !pick.taken && pick.cabin === c.id, `${f.number} ${c.id}: best seat ${pick && pick.id}`);
        const right = NB.seats.move(map, c.id, pick, 1, 0);
        assert.ok(!right || (!right.taken && right.row === pick.row), `${f.number}: right of ${pick.id} is ${right && right.id}`);
      });
    });
  });
})();
