/* Tests for js/ics.js, the calendar file for a booked flight. */
(() => {
  const bytes = (s) => new TextEncoder().encode(s).length;
  const unfold = (ics) => ics.replace(/\r\n /g, '');
  const field = (ics, name) => {
    const line = unfold(ics).split('\r\n').find((l) => l.startsWith(name + ':'));
    return line === undefined ? undefined : line.slice(name.length + 1);
  };
  const booking = (from, to, date) => ({
    flight: NB.searchFlights(from, to, date)[0],
    ticket: { pnr: 'K7QX2M', gate: 'B12' },
    seat: { id: '14A' },
    cabinName: 'Economy',
  });
  const NOW = new Date('2026-12-01T09:30:00Z');

  test('ics: times are written in UTC with no separators', () => {
    assert.equal(NB.ics.time(new Date('2026-12-22T11:40:05.123Z')), '20261222T114005Z');
  });

  test('ics: commas, semicolons, backslashes and newlines are escaped', () => {
    assert.equal(NB.ics.text('Heathrow, London; T5'), 'Heathrow\\, London\\; T5');
    assert.equal(NB.ics.text('a\\b'), 'a\\\\b');
    assert.equal(NB.ics.text('line 1\nline 2'), 'line 1\\nline 2');
  });

  test('ics: long lines fold at 75 bytes and unfold back to the original', () => {
    const line = 'DESCRIPTION:' + 'x'.repeat(200);
    const folded = NB.ics.fold(line);
    const parts = folded.split('\r\n');
    assert.ok(parts.length > 2, 'a 212-character line needs at least 3 lines');
    parts.forEach((p, i) => {
      assert.ok(bytes(p) <= 75, `line ${i} is ${bytes(p)} bytes`);
      if (i) assert.equal(p[0], ' ', `line ${i} starts with a space`);
    });
    assert.equal(bytes(parts[0]), 75, 'the first line is filled to exactly 75 bytes');
    assert.equal(unfold(folded), line);
    assert.equal(NB.ics.fold('SHORT:line'), 'SHORT:line', 'short lines are left alone');
  });

  test('ics: folding never splits a multi-byte character', () => {
    const line = '→'.repeat(60); // 3 bytes each
    const parts = NB.ics.fold(line).split('\r\n');
    assert.equal(parts[0], '→'.repeat(25), '25 arrows are exactly 75 bytes');
    parts.forEach((p, i) => assert.ok(bytes(p) <= 75, `line ${i} is ${bytes(p)} bytes`));
    assert.equal(unfold(parts.join('\r\n')), line);
  });

  test('ics: a booked flight becomes one well-formed event', () => {
    const b = booking('JFK', 'LHR', '2026-12-22');
    const ics = NB.ics.flightEvent(b, NOW);
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'), 'starts with BEGIN:VCALENDAR');
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'), 'ends with END:VCALENDAR and a line break');
    assert.equal(/[^\r]\n/.test(ics), false, 'every line ends with CRLF, never a bare LF');
    ics.split('\r\n').forEach((l, i) => assert.ok(bytes(l) <= 75, `line ${i} is ${bytes(l)} bytes`));
    assert.equal(unfold(ics).match(/^BEGIN:VEVENT$/gm).length, 1, 'one event');
    assert.equal(field(ics, 'DTSTART'), NB.ics.time(b.flight.dep));
    assert.equal(field(ics, 'DTEND'), NB.ics.time(b.flight.arr));
    assert.equal(field(ics, 'DTSTAMP'), '20261201T093000Z');
    assert.equal(field(ics, 'UID'), `K7QX2M-${b.flight.id}@nimbus-air.demo`);
    assert.equal(field(ics, 'SUMMARY'), `${b.flight.number} JFK → LHR`);
    assert.ok(field(ics, 'LOCATION').includes('\\, New York (JFK)'), 'the comma in the location is escaped');
    assert.equal(field(ics, 'TRIGGER'), '-PT3H', 'reminder 3 hours before');
  });

  test('ics: the description gives seat, gate and local arrival time', () => {
    const b = booking('SFO', 'HND', '2026-12-22');
    const desc = field(NB.ics.flightEvent(b, NOW), 'DESCRIPTION');
    assert.ok(desc.startsWith('Seat 14A · Economy\\n'), desc);
    assert.ok(desc.includes(' at gate B12 (local time)'), 'gate');
    const tokyo = `${NB.fmtDate(b.flight.arr, 'Asia/Tokyo')} at ${NB.fmtTime(b.flight.arr, 'Asia/Tokyo')} local time`;
    assert.ok(desc.includes(`Arrives Tokyo (HND) ${tokyo}`), 'arrival is in Tokyo time, across the date line');
    assert.ok(desc.includes('Booking reference K7QX2M'), 'booking reference');
  });
})();
