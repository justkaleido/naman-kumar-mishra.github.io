/* A hand-drawn pen circle around a box, as SVG path data. The seed makes each one a
   little different, but the same every time it is redrawn. */
window.penCircle = (x, y, width, height, seed = 0) => {
  const rx = width / 2, ry = height / 2, points = [], last = 18;

  /* A squarish loop that starts at the upper left and runs a little past its own start.
     Points sit closer together at the two ends, where the pen turns. */
  for (let i = 0; i <= last; i++) {
    const turn = -2.3 + i / (last - 1.6) * Math.PI * 2, angle = turn - .3 * Math.sin(2 * turn);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const square = (Math.abs(cos) ** 2.5 + Math.abs(sin) ** 2.5) ** (-1 / 2.5);
    points.push([
      x + rx + cos * square * (rx + Math.sin(turn + seed) * Math.min(3, height * .08)),
      y + ry + sin * square * ry * (1 + .1 * Math.sin(turn * 1.7 + seed * 2)) + (i / last - .5) * height * .22,
    ]);
  }

  /* One smooth line through all of them */
  const show = numbers => numbers.map(n => n.toFixed(1)).join(' ');
  let path = 'M' + show(points[0]);
  for (let i = 0; i < last; i++) {
    const before = points[Math.max(0, i - 1)], from = points[i], to = points[i + 1], after = points[Math.min(last, i + 2)];
    path += 'C' + show([
      from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6,
      to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6,
      ...to,
    ]);
  }
  return path;
};
