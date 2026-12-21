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

  /** How much a typical traveller wants seat s: a window beats an aisle, both beat a middle,
      extra legroom is worth a lot, and every row further back or dollar of seat fee costs a little.
      `frontRow` is the first row of the seats being compared. */
  const score = (s, frontRow) =>
    (s.type === 'Window' ? 30 : s.type === 'Aisle' ? 18 : 0) + (s.extra ? 25 : 0) - (s.row - frontRow) * 0.8 - s.price * 0.2;

  /** The highest-scoring open seat in the cabin (among those `test` accepts), or null if none is open. */
  function best(map, cabin, test) {
    const pool = open(map, cabin, test);
    if (!pool.length) return null;
    const front = pool[0].row;
    return pool.reduce((a, b) => (score(b, front) > score(a, front) ? b : a));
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

  NB.seats = { open, score, best, move };
})();
