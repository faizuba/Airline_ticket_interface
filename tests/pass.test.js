/* Tests for js/pass.js: the text printed in each field of the boarding pass.
   Only NB.passFields() and NB.aircraftCode() are checked here; drawing the pass needs a page. */
(() => {
  /** A booking at each stage, like the state app.js holds as you go through the steps. */
  const booking = (from = 'JFK', to = 'LHR', date = '2026-12-22') => {
    const flight = NB.searchFlights(from, to, date)[0];
    const seat = Object.values(NB.buildSeatMap(flight.aircraft, flight).seats).find((s) => !s.taken);
    const pax = { first: 'Ada', last: 'Lovelace', email: 'ada@example.com' };
    return {
      route: { from: flight.from, to: flight.to },
      flight: { from: flight.from, to: flight.to, flight },
      seat: { from: flight.from, to: flight.to, flight, seat, cabin: seat.cabin, cabinName: seat.cabinName },
      paid: {
        from: flight.from, to: flight.to, flight, seat, cabin: seat.cabin, cabinName: seat.cabinName,
        pax, ticket: NB.issueTicket(flight, seat, pax.last),
      },
    };
  };

  test('pass: aircraft codes have one maker letter (B787-9, A350-900)', () => {
    const expected = { A220: 'A220-300', A21N: 'A321neo', B789: 'B787-9', A359: 'A350-900', B77W: 'B777-300ER' };
    Object.values(NB.aircraft).forEach((a) => {
      assert.equal(NB.aircraftCode(a), expected[a.id], a.id);
    });
    assert.equal(Object.keys(NB.aircraft).length, Object.keys(expected).length, 'a new aircraft type needs a line here');
  });

  test('pass: aircraft code works for a maker whose names have no letter yet', () => {
    assert.equal(NB.aircraftCode({ maker: 'Airbus', name: '330-900' }), 'A330-900');
    assert.equal(NB.aircraftCode({ maker: 'Boeing', name: 'B737' }), 'B737');
  });

  test('pass: an empty booking leaves every field blank', () => {
    const fields = NB.passFields({});
    assert.ok(Object.keys(fields).length >= 14, 'all fields listed');
    Object.entries(fields).forEach(([k, v]) => assert.equal(v, null, k));
  });

  test('pass: fields fill in as the booking grows', () => {
    const b = booking();
    const known = (s) => Object.keys(NB.passFields(s)).filter((k) => NB.passFields(s)[k] !== null).join();
    assert.equal(known(b.route), 'from,fromCity,to,toCity');
    assert.equal(known(b.flight), 'from,fromCity,to,toCity,flight,date,dep,aircraft');
    assert.equal(known(b.seat), 'from,fromCity,to,toCity,flight,date,dep,aircraft,cabin,seat,group');
    assert.equal(known(b.paid), 'from,fromCity,to,toCity,flight,date,dep,aircraft,cabin,seat,group,name,gate,board');
  });

  test('pass: a finished booking prints the expected text', () => {
    const s = booking().paid, f = s.flight, fields = NB.passFields(s);
    assert.equal(fields.from, 'JFK');
    assert.equal(fields.to, 'LHR');
    assert.equal(fields.flight, f.number);
    assert.equal(fields.aircraft, NB.aircraftCode(f.aircraft));
    assert.ok(!/^(AA|BB)/.test(fields.aircraft), fields.aircraft);
    assert.equal(fields.cabin, s.cabinName.toUpperCase());
    assert.equal(fields.seat, s.seat.id);
    assert.equal(fields.group, NB.boardingGroup(s.seat));
    assert.equal(fields.name, 'LOVELACE/ADA');
    assert.equal(fields.gate, s.ticket.gate);
    // Times are local to the departure airport, like a real pass.
    assert.equal(fields.dep, NB.fmtTime(f.dep, f.from.tz));
    assert.equal(fields.board, NB.fmtTime(NB.boardingTime(f), f.from.tz));
    assert.equal(fields.date, NB.fmtShortDate(f.dep, f.from.tz));
  });

  test('pass: passenger name is LAST/FIRST, or just LAST without a first name', () => {
    const s = booking().paid;
    assert.equal(NB.passFields({ ...s, pax: { first: 'José', last: 'Núñez' } }).name, 'NÚÑEZ/JOSÉ');
    assert.equal(NB.passFields({ ...s, pax: { first: '', last: 'Lovelace' } }).name, 'LOVELACE');
    assert.equal(NB.passFields({ ...s, pax: { first: 'Ada', last: '' } }).name, null, 'no last name yet');
  });
})();
