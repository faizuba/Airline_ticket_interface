/* ==========================================================
   Nimbus Air — choosing a seat: "Pick the best seat for me"
   and moving between open seats with the arrow keys.
   Kept apart from app.js so tests/index.html can check it.
   Every function takes the seat map from NB.buildSeatMap.
   ========================================================== */
(function () {
  const NB = (window.NB = window.NB || {});

  /** Open seats in one cabin, front to back and left to right. With `test`, only the seats it accepts. */
  const open = (map, cabin, test) =>
    map.rows.filter((r) => r.cabin === cabin).flatMap((r) => r.seats).filter((s) => !s.taken && (!test || test(s)));

  /** True if seat s is on the side of the aircraft that faces the sun. `side` is 'left' or 'right'
      (from NB.sunSide); seats with x < 0 are on the left. */
  const sunny = (s, side) => (s.x < 0) === (side === 'left');

  /** Extra points for a window away from the sun: about the same as 10 rows further back or a
      $40 seat fee, so shade decides between similar seats but never buys a much worse one. */
  const SHADE_BONUS = 8;

  /** How much a typical traveller wants seat s: a window beats an aisle, both beat a middle,
      extra legroom is worth a lot, and every row further back or dollar of seat fee costs a little.
      `frontRow` is the first row of the seats being compared. When the sun stays on one side
      (`sunSide` 'left' or 'right'), windows on the other side get SHADE_BONUS. */
  const score = (s, frontRow, sunSide) =>
    (s.type === 'Window' ? 30 : s.type === 'Aisle' ? 18 : 0) + (s.extra ? 25 : 0) - (s.row - frontRow) * 0.8 - s.price * 0.2 +
    (sunSide && s.type === 'Window' && !sunny(s, sunSide) ? SHADE_BONUS : 0);

  /** The highest-scoring open seat in the cabin (among those `test` accepts), or null if none is open.
      Pass `sunSide` on daytime flights where the sun stays on one side, to prefer shady windows. */
  function best(map, cabin, test, sunSide) {
    const pool = open(map, cabin, test);
    if (!pool.length) return null;
    const front = pool[0].row;
    return pool.reduce((a, b) => (score(b, front, sunSide) > score(a, front, sunSide) ? b : a));
  }

  /** Where an arrow key goes from seat `cur`. dx (−1 or 1) steps along the row, skipping taken seats;
      dy (−1 or 1) goes to the nearest row with an open seat and picks the one closest across.
      Up and down can cross into the next cabin. With no seat chosen yet, it's the cabin's first
      open seat. Returns null when there's nowhere to go. */
  function move(map, cabin, cur, dx, dy, test) {
    const ok = (s) => !s.taken && (!test || test(s));
    if (!cur) return open(map, cabin, test)[0] || null;
    const rows = map.rows;
    const ri = rows.findIndex((r) => r.num === cur.row);
    if (ri < 0) return null;
    if (dx) {
      const seats = rows[ri].seats;
      for (let i = seats.findIndex((s) => s.id === cur.id) + dx; i >= 0 && i < seats.length; i += dx) if (ok(seats[i])) return seats[i];
      return null;
    }
    for (let r = ri + dy; r >= 0 && r < rows.length; r += dy) {
      const choices = rows[r].seats.filter(ok);
      if (choices.length) return choices.reduce((a, b) => (Math.abs(b.x - cur.x) < Math.abs(a.x - cur.x) ? b : a));
    }
    return null;
  }

  NB.seats = { open, sunny, score, best, move, SHADE_BONUS };
})();
