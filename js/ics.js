/* ==========================================================
   Nimbus Air — calendar file (.ics) for a booked flight
   Kept apart from app.js so tests/index.html can check it.
   ========================================================== */
(function () {
  const NB = (window.NB = window.NB || {});

  /** A Date as an iCalendar UTC time: 2026-12-22T11:40:00Z -> 20261222T114000Z. */
  const time = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  /** Escape text for an iCalendar value: backslash, comma, semicolon and newline. */
  const text = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

  /** Fold a content line at 75 bytes, as the iCalendar format asks. Each extra
      line starts with a space, which counts toward its 75. Characters like → are
      2–3 bytes in UTF-8, and a line is never broken in the middle of one. */
  function fold(line) {
    const enc = new TextEncoder();
    const out = [];
    let cur = '', bytes = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
      cur += ch;
      bytes += n;
    }
    out.push(cur);
    return out.join('\r\n ');
  }

  /** The whole .ics file for a booking ({ flight, ticket, seat, cabinName }),
      with a reminder 3 hours before departure. `now` stamps when it was made. */
  function flightEvent(booking, now = new Date()) {
    const f = booking.flight, t = booking.ticket, A = f.from, B = f.to;
    const board = new Date(f.dep.getTime() - 40 * 60000);
    const desc = [
      `Seat ${booking.seat.id} · ${booking.cabinName}`,
      `Boarding ${NB.fmtTime(board, A.tz)} at gate ${t.gate} (local time)`,
      `Arrives ${B.city} (${B.code}) ${NB.fmtDate(f.arr, B.tz)} at ${NB.fmtTime(f.arr, B.tz)} local time`,
      `Aircraft: ${f.aircraft.maker} ${f.aircraft.name}`,
      `Booking reference ${t.pnr}`,
      'Nimbus Air demo booking: not a real ticket.',
    ].join('\n');
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nimbus Air//Booking demo//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${t.pnr}-${f.id}@nimbus-air.demo`,
      `DTSTAMP:${time(now)}`,
      `DTSTART:${time(f.dep)}`,
      `DTEND:${time(f.arr)}`,
      `SUMMARY:${text(`${f.number} ${A.code} → ${B.code}`)}`,
      `LOCATION:${text(`${A.name}, ${A.city} (${A.code})`)}`,
      `DESCRIPTION:${text(desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT3H',
      `DESCRIPTION:${text(`Time to head to ${A.code}: ${f.number} departs in 3 hours`)}`,
      'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ];
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  NB.ics = { time, text, fold, flightEvent };
})();
