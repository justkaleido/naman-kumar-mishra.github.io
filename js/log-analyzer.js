/* The log analyzer demo. It makes up a test run as plain text, reads that text back,
   and groups the failures by cause. The canvas then folds the run so it fits on one
   screen: passing lines shrink to strokes and failing lines stay readable. */
(() => {
  const root = document.querySelector('.analyzer');
  const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
  const summary = root.querySelector('.summary'), list = root.querySelector('.causes');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const LINE = 28, EDGE = 18; /* line height, and room at each side for the pen circles */

  /* ---------- Reading a log ---------- */

  const ENTRY = /^(\d\d:\d\d:\d\d) (PASS|FAIL) (\w+)(?:: (.+))?$/;
  const MEANING = [
    [/^AssertionError: ([\d.]+) != ([\d.]+)$/, (a, b) => `Amounts differ by ${Math.abs(a - b).toFixed(2)}`],
    [/^TimeoutError: (\S+) after (\S+)$/, (who, time) => `${who} did not answer in ${time}`],
    [/^ConnectionError: (\d+) from (\S+)$/, (code, who) => `${who} answered with a ${code}`],
    [/^KeyError: '(\w+)'$/, field => `The field ${field} is missing`],
    [/^ValueError: bad date (\S+)$/, date => `${date} is not a real date`],
  ];

  function explain(error) {
    for (const [pattern, words] of MEANING) {
      const found = error.match(pattern);
      if (found) return words(...found.slice(1));
    }
    return error;
  }

  function analyze(log) {
    const lines = log.split('\n').map(text => {
      const [, time, result, test, error = ''] = text.match(ENTRY);
      return { text, time, test, error, failed: result === 'FAIL' };
    });
    const causes = new Map();
    for (const line of lines) if (line.failed) {
      const name = explain(line.error);
      if (!causes.has(name)) causes.set(name, { name, lines: [] });
      causes.get(name).lines.push(line);
      line.cause = causes.get(name);
    }
    return { lines, causes: [...causes.values()].sort((a, b) => b.lines.length - a.lines.length) };
  }

  /* ---------- Making one up ---------- */

  const random = n => Math.floor(Math.random() * n);
  const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const amount = () => (random(180) + 20) * 5;

  const TESTS = ['balances_match', 'totals_match_source', 'fees_add_up', 'date_rolls_over_weekend', 'rate_rounds_half_even', 'duplicate_is_rejected', 'limit_is_enforced', 'order_is_accepted', 'retry_is_idempotent', 'schema_matches', 'row_counts_match', 'null_amount_is_rejected', 'cutoff_is_respected', 'holiday_is_skipped', 'refund_is_posted', 'statement_opens', 'currency_is_valid', 'audit_row_is_written', 'user_can_sign_in', 'export_has_headers'];
  const FAULTS = [
    { tests: ['ledger_total', 'totals_match', 'fees_add_up', 'rate_rounds', 'refund_posts'], error: () => { const a = amount(); return `AssertionError: ${(a - .01).toFixed(2)} != ${a.toFixed(2)}`; } },
    { tests: ['rate_is_fresh', 'usd_to_inr', 'eur_to_usd', 'rate_history'], error: () => 'TimeoutError: fx-rates after 30s' },
    { tests: ['pay_by_card', 'pay_by_upi', 'pay_refund'], error: () => 'ConnectionError: 503 from payments' },
    { tests: ['trade_settles', 'settlement_report', 'late_trade_is_flagged'], error: () => "KeyError: 'settle_date'" },
    { tests: ['month_end', 'feb_statement'], error: () => 'ValueError: bad date 2026-02-30' },
  ];

  function makeRun(length) {
    const failures = shuffle(FAULTS).slice(0, 3).flatMap(fault =>
      shuffle(fault.tests).slice(0, 1 + random(4)).map(test => `FAIL test_${test}: ${fault.error()}`));
    const lines = Array.from({ length: length - failures.length }, () => `PASS test_${TESTS[random(TESTS.length)]}`);
    for (const failure of failures) lines.splice(4 + random(lines.length - 8), 0, failure);
    let clock = 7200 + random(3600);
    return lines.map(line => {
      clock += 1 + random(6);
      return [clock / 3600, clock / 60 % 60, clock % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':') + ' ' + line;
    }).join('\n');
  }

  /* ---------- Drawing ---------- */

  let W, H, size, charWidth, run, chosen, chosenAt, started, request = 0;
  const PRINT = 1900, FOLD = 1100;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp = t => Math.min(1, Math.max(0, t));

  function measure() {
    const ratio = Math.min(devicePixelRatio, 2);
    W = canvas.clientWidth - EDGE * 2;
    H = canvas.clientHeight;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, EDGE * ratio, 0);
    size = W < 420 ? 11.5 : W < 540 ? 12.5 : 13.5;
    ctx.font = `450 ${size}px Martian, monospace`;
    charWidth = ctx.measureText('0').width;
  }

  function draw(now) {
    const { lines } = run, elapsed = now - started;
    const printed = clamp(elapsed / PRINT) * lines.length;
    const failures = lines.filter(line => line.failed).length;
    const thin = (H - failures * LINE) / (lines.length - failures);
    const room = Math.floor(W / charWidth);

    /* Each line folds a moment after the one above it */
    let total = 0;
    const heights = lines.map((line, i) => {
      if (i >= printed) return 0;
      const folded = line.failed ? 0 : ease(clamp((elapsed - PRINT - 200 - i / lines.length * 350) / (FOLD - 350)));
      const height = LINE + (thin - LINE) * folded;
      total += height;
      return height;
    });

    ctx.clearRect(-EDGE, 0, W + EDGE * 2, H);
    ctx.textBaseline = 'middle';
    let y = Math.min(0, H - total);
    lines.forEach((line, i) => {
      const h = heights[i], middle = y + h / 2;
      y += h;
      line.middle = middle;
      if (!h || middle < -LINE || middle > H + LINE) return;
      const text = line.text.length > room ? line.text.slice(0, room - 1) + '…' : line.text;
      const squash = h / LINE, legible = clamp((squash - .2) / .3);
      if (legible) {
        ctx.save();
        ctx.translate(0, middle);
        ctx.scale(1, squash);
        ctx.font = `${line.failed ? 800 : 450} ${size}px Martian, monospace`;
        ctx.fillStyle = '#1b1e5c';
        ctx.globalAlpha = line.failed ? 1 : .82 * legible;
        ctx.fillText(i + 1 > printed ? text.slice(0, (printed - i) * text.length) : text, 0, 0);
        ctx.restore();
      }
      if (legible < 1) {
        ctx.fillStyle = '#1b1e5c';
        ctx.globalAlpha = .5 * (1 - legible);
        let x = 0;
        for (const word of text.split(' ')) {
          ctx.fillRect(x, middle - .6, word.length * charWidth, 1.2);
          x += (word.length + 1) * charWidth;
        }
        ctx.globalAlpha = 1;
      }
    });

    if (chosen) {
      ctx.strokeStyle = '#e63a12';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      chosen.lines.forEach((line, i) => {
        const drawn = still.matches ? 1 : clamp((now - chosenAt - i * 120) / 380);
        if (!drawn) return;
        const width = Math.min(W, line.text.length * charWidth), long = 2.4 * (width + LINE);
        ctx.setLineDash([long * drawn, long * 2]);
        ctx.stroke(new Path2D(penCircle(-12, line.middle - 14, width + 24, 28, line.middle)));
      });
      ctx.setLineDash([]);
    }
  }

  function tick(now) {
    request = 0;
    draw(now);
    if (now - started >= PRINT + FOLD + 200 && !list.childElementCount) report();
    const busy = now - started < PRINT + FOLD + 300 || chosen && now - chosenAt < 500 + chosen.lines.length * 120;
    if (busy) request = requestAnimationFrame(tick);
  }
  const animate = () => { if (!request) request = requestAnimationFrame(tick); };

  /* ---------- The report ---------- */

  function choose(cause) {
    chosen = cause;
    chosenAt = performance.now();
    [...list.querySelectorAll('button')].forEach((button, i) => button.setAttribute('aria-pressed', run.causes[i] === cause));
    animate();
  }

  function report() {
    const failures = run.lines.filter(line => line.failed).length;
    summary.textContent = `${run.lines.length} lines came in.\n${failures} tests failed,\nfor ${run.causes.length} reasons.`;
    list.replaceChildren(...run.causes.map(cause => {
      const item = document.createElement('li'), button = document.createElement('button');
      const part = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
      const { length } = cause.lines;
      button.type = 'button';
      button.append(part('b', cause.name), part('code', cause.lines[0].error), part('span', `${length} ${length === 1 ? 'test' : 'tests'}, first at ${cause.lines[0].time}`));
      button.addEventListener('click', () => choose(cause));
      item.append(button);
      return item;
    }));
    choose(run.causes[0]);
  }

  function start() {
    run = analyze(makeRun((W < 420 ? 84 : 120) + random(40)));
    chosen = null;
    summary.textContent = 'Printing…';
    list.replaceChildren();
    started = performance.now() - (still.matches ? 1e5 : 0);
    animate();
  }

  root.querySelector('.button').addEventListener('click', start);

  /* A failing line in the log can be clicked too */
  function lineAt(e) {
    const y = e.clientY - canvas.getBoundingClientRect().top;
    return list.childElementCount ? run.lines.find(line => line.failed && Math.abs(line.middle - y) < LINE / 2) : null;
  }
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = lineAt(e) ? 'pointer' : ''; });
  canvas.addEventListener('click', e => {
    const line = lineAt(e);
    if (line) choose(line.cause);
  });

  Promise.all(['450 13px Martian', '800 13px Martian'].map(f => document.fonts.load(f))).catch(() => { }).then(() => {
    measure();
    new ResizeObserver(() => { measure(); if (run) draw(performance.now()); }).observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      start();
    }, { threshold: .35 });
    seen.observe(canvas);
  });
})();
