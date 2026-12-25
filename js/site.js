/* Everything on the page that isn't the 3D paper or the log analyzer. */
(() => {
  const $ = (selector, from = document) => from.querySelector(selector);
  const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const INK = '#1b1e5c', CANARY = '#fbd95c';

  /* Give a canvas one pixel per screen pixel and return its drawing context */
  function fit(canvas) {
    const ratio = Math.min(devicePixelRatio, 2), ctx = canvas.getContext('2d');
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return ctx;
  }

  /* Run something once, when an element comes into view */
  function whenSeen(element, run, threshold = .4) {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      run();
    }, { threshold });
    seen.observe(element);
  }

  /* ---------- Menu ---------- */

  const menu = $('#menu'), menuButton = $('.menu-button');
  function toggleMenu(open) {
    menu.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', open);
    menuButton.textContent = open ? 'Close' : 'Menu';
  }
  menuButton.addEventListener('click', () => toggleMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', e => { if (e.target.closest('a')) toggleMenu(false); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !menu.classList.contains('open')) return;
    toggleMenu(false);
    menuButton.focus();
  });
  document.addEventListener('click', e => { if (!e.target.closest('.bar')) toggleMenu(false); });

  /* Mark the section being read */
  const reading = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) $$('a', menu).forEach(a => {
      if (a.hash === '#' + target.id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }, { rootMargin: '-45% 0px -54%' });
  $$('#paper, main > section, #contact').forEach(part => reading.observe(part));

  /* ---------- Keep the text on the paper's printed bars ---------- */

  function snap() {
    const BAR = 56, main = $('main'), up = length => Math.ceil(length / BAR - .02) * BAR;
    for (const section of $$('main > section, #contact')) {
      const blocks = $$('.portrait, .rows, .rows tr, .rows > div, .job, .analyzer', section);
      [section, ...blocks].forEach(block => block.removeAttribute('style'));
      for (const block of blocks) {
        const box = block.getBoundingClientRect();
        if (block.matches('.rows, .job, .analyzer')) {
          const from = box.top - main.getBoundingClientRect().top;
          block.style.marginTop = parseFloat(getComputedStyle(block).marginTop) + up(from) - from + 'px';
        } else block.style.height = up(box.height) + 'px';
      }
      section.style.minHeight = up(section.offsetHeight / 2) * 2 + 'px'; /* a white bar and a tinted one */
    }
  }

  /* ---------- Pen marks ---------- */

  const pen = $('#pen');
  function circle(box, delay, padX = 9, padY = 4) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const height = Math.max(box.height + padY * 2, 30), middle = box.top + scrollY + box.height / 2;
    path.setAttribute('d', penCircle(box.left + scrollX - padX, middle - height / 2, box.width + padX * 2, height, box.left + middle));
    path.setAttribute('pathLength', 1);
    path.style.animationDelay = delay + 'ms';
    pen.append(path);
  }

  /* ---------- Skill finder ---------- */

  const finder = $('.finder'), skills = $$('#skills [data-find]');
  let chosen = null, mentions = [], at = 0;

  function find(skill) {
    const pattern = new RegExp(`\\b(?:${skill.dataset.find})\\b`, 'gi'), found = [];
    for (const area of [$('main'), $('#contact')]) {
      const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT, node =>
        node.parentElement.closest('[aria-hidden], .analyzer, canvas') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
      for (let node; node = walker.nextNode();) for (const match of node.data.matchAll(pattern)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        found.push(range);
      }
    }
    return found;
  }

  /* A negative delay shows the circles already drawn */
  function redraw(delay = -1000) {
    pen.replaceChildren();
    const line = $('.tail .fail');
    if (line.offsetWidth) circle(line.getBoundingClientRect(), delay, 12, 2);
    mentions.forEach((range, i) => { for (const box of range.getClientRects()) circle(box, delay + 60 * i); });
  }

  function choose(skill) {
    if (chosen) chosen.setAttribute('aria-pressed', 'false');
    chosen = skill;
    mentions = skill ? find(skill) : [];
    finder.hidden = !skill;
    if (skill) {
      skill.setAttribute('aria-pressed', 'true');
      at = Math.max(0, mentions.findIndex(range => skill.contains(range.startContainer)));
      $('p', finder).textContent = `${skill.textContent}: ${mentions.length} mentions`;
    }
    redraw(0);
  }

  for (const skill of skills) if (find(skill).length > 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = skill.textContent;
    button.dataset.find = skill.dataset.find;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => choose(chosen === button ? null : button));
    skill.replaceWith(button);
  }

  finder.addEventListener('click', e => {
    const { go } = e.target.dataset;
    if (go === 'clear') {
      const skill = chosen;
      choose(null);
      skill.focus({ preventScroll: true });
    }
    if (go === 'next') {
      at = (at + 1) % mentions.length;
      const box = mentions[at].getBoundingClientRect();
      scrollTo({ top: scrollY + box.top - innerHeight * .4, behavior: still.matches ? 'auto' : 'smooth' });
      $('p', finder).textContent = `${chosen.textContent}: ${at + 1} of ${mentions.length}`;
    }
  });

  /* ---------- One dot for each month in a job ---------- */

  for (const row of $$('.months')) {
    const [fromYear, fromMonth] = row.dataset.from.split('-').map(Number), now = new Date();
    const [toYear, toMonth] = row.dataset.to ? row.dataset.to.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1];
    const months = (toYear - fromYear) * 12 + toMonth - fromMonth + 1;
    row.append(...Array.from({ length: months }, () => document.createElement('i')));
    row.previousElementSibling.append(`, ${months} months`);
    if (row.dataset.to) row.lastChild.className = 'done';
  }

  /* ---------- 400 students, one dot each ---------- */

  (() => {
    const canvas = $('.students canvas'), pointer = { x: -999, y: -999 };
    let ctx, W, H, radius, dots = [], request = 0, awake = false, last = 0;

    /* Lay a grid over the words "400+" and keep the 400 points that fall inside */
    function places() {
      const test = document.createElement('canvas'), t = test.getContext('2d', { willReadFrequently: true });
      test.width = W;
      test.height = H;
      t.font = '700 200px Anek';
      const size = Math.min(200 * (W - 8) / t.measureText('400+').width, H * 1.36);
      t.font = `700 ${size}px Anek`;
      const box = t.measureText('400+');
      t.fillText('400+', 4, (H + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
      const { data } = t.getImageData(0, 0, W, H);
      const inside = gap => {
        const points = [];
        for (let y = gap / 2, row = 0; y < H; y += gap * .866, row++) for (let x = gap / 2 + row % 2 * gap / 2; x < W; x += gap) {
          if (data[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 127) points.push([x, y]);
        }
        return points;
      };
      let gap = 40, points = [];
      while (points.length < 400 && gap > 2) points = inside(gap -= .1);
      for (let extra = points.length - 400; extra > 0; extra--) points.splice(Math.floor(points.length * extra / (points.length - 399.5)) % points.length, 1);
      radius = gap * .36;
      return points;
    }

    function layout() {
      ctx = fit(canvas);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      dots = places().map(([x, y], i) => ({ x: dots[i] ? dots[i].x : x, y: dots[i] ? dots[i].y : y, vx: 0, vy: 0, tx: x, ty: y }));
      if (!awake && !still.matches) for (const dot of dots) { dot.x = Math.random() * W; dot.y = -20 - Math.random() * H * 1.5; }
      run();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = INK;
      ctx.beginPath();
      for (const { x, y } of dots) { ctx.moveTo(x + radius, y); ctx.arc(x, y, radius, 0, 7); }
      ctx.fill();
    }

    /* Each dot is on a soft spring and moves out of the pointer's way */
    function step() {
      const reach = Math.min(90, W * .14);
      let moving = false;
      for (const dot of dots) {
        const dx = dot.x - pointer.x, dy = dot.y - pointer.y, d = Math.hypot(dx, dy) || 1;
        if (d < reach) { const push = (1 - d / reach) * 2.4; dot.vx += dx / d * push; dot.vy += dy / d * push; }
        dot.vx = (dot.vx + (dot.tx - dot.x) * .012) * .88;
        dot.vy = (dot.vy + (dot.ty - dot.y) * .012) * .88;
        dot.x += dot.vx;
        dot.y += dot.vy;
        if (Math.abs(dot.vx) + Math.abs(dot.vy) + Math.abs(dot.tx - dot.x) + Math.abs(dot.ty - dot.y) > .05) moving = true;
      }
      return moving;
    }

    function tick(now) {
      request = 0;
      let moving = true;
      for (last = Math.max(last, now - 50); moving && now - last >= 16; last += 16) moving = step();
      draw();
      if (moving) run();
    }

    function run() {
      if (still.matches) { for (const dot of dots) { dot.x = dot.tx; dot.y = dot.ty; } draw(); return; }
      if (awake && !request) request = requestAnimationFrame(tick);
    }

    canvas.addEventListener('pointermove', e => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
      run();
    });
    for (const gone of ['pointerleave', 'pointercancel', 'pointerup']) canvas.addEventListener(gone, () => { pointer.x = pointer.y = -999; run(); });

    document.fonts.load('700 20px Anek').catch(() => { }).then(() => {
      layout();
      new ResizeObserver(() => { if (canvas.clientWidth !== W || canvas.clientHeight !== H) layout(); }).observe(canvas);
      whenSeen(canvas, () => { awake = true; run(); });
    });
  })();

  /* ---------- Portrait, first printed in dots and then in color ---------- */

  (() => {
    const photo = $('.portrait img'), canvas = $('.portrait canvas'), dots = document.createElement('canvas');
    let ctx, W, H, began = 0, request = 0, loupe = null;
    const PRINT = 1500, REST = 350, COLOR = 1100;

    function printDots() {
      ctx = fit(canvas);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      const step = W / 92, cols = 92, rows = Math.ceil(H / step);
      const small = document.createElement('canvas'), s = small.getContext('2d', { willReadFrequently: true });
      small.width = cols;
      small.height = rows;
      const high = photo.naturalHeight / photo.naturalWidth * cols;
      s.imageSmoothingQuality = 'high';
      s.drawImage(photo, 0, rows - high, cols, high);
      const { data } = s.getImageData(0, 0, cols, rows), ratio = canvas.width / W;
      dots.width = canvas.width;
      dots.height = canvas.height;
      const d = dots.getContext('2d');
      d.scale(ratio, ratio);
      d.fillStyle = CANARY;
      d.fillRect(0, 0, W, H);
      d.fillStyle = INK;
      d.beginPath();
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const k = (y * cols + x) * 4, light = (data[k] * .3 + data[k + 1] * .59 + data[k + 2] * .11) / 255;
        const r = Math.sqrt(Math.max(0, 1.02 - Math.pow(light, .8))) * data[k + 3] / 255 * step * .68;
        if (r < step * .12) continue;
        const cx = (x + .5) * step, cy = (y + .5) * step;
        d.moveTo(cx + r, cy);
        d.arc(cx, cy, r, 0, 7);
      }
      d.fill();
    }

    function draw(now) {
      request = 0;
      const time = still.matches ? 1e6 : began ? now - began : 0;
      const printed = Math.min(1, time / PRINT) * H, colored = Math.min(1, Math.max(0, (time - PRINT - REST) / COLOR)) * H;
      ctx.clearRect(0, 0, W, H);
      if (colored < H) {
        ctx.fillStyle = CANARY;
        ctx.fillRect(0, printed, W, H - printed);
        const k = canvas.height / H;
        if (printed > colored) ctx.drawImage(dots, 0, colored * k, canvas.width, (printed - colored) * k, 0, colored, W, printed - colored);
        ctx.fillStyle = '#e63a12';
        if (printed < H) ctx.fillRect(0, printed - 2, W, 4);
        else if (colored > 0) ctx.fillRect(0, colored - 2, W, 4);
      } else if (loupe) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(loupe.x, loupe.y, W * .2, 0, 7);
        ctx.clip();
        ctx.drawImage(dots, 0, 0, W, H);
        ctx.restore();
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
      if (began && colored < H) run();
    }
    function run() { if (!request) request = requestAnimationFrame(draw); }

    canvas.addEventListener('pointermove', e => {
      const box = canvas.getBoundingClientRect();
      loupe = { x: e.clientX - box.left, y: e.clientY - box.top };
      run();
    });
    canvas.addEventListener('pointerleave', () => { loupe = null; run(); });

    photo.decode().then(() => {
      printDots();
      run();
      new ResizeObserver(() => { if (canvas.clientWidth !== W) { printDots(); run(); } }).observe(canvas);
      whenSeen(canvas, () => { began = performance.now(); run(); });
    }).catch(() => canvas.remove());
  })();

  /* ---------- Contact form: opens the visitor's own email app ---------- */

  $('form').addEventListener('submit', e => {
    e.preventDefault();
    const { from, message } = e.target.elements;
    location.href = `mailto:pmishra0850@gmail.com?subject=${encodeURIComponent(`Hello from ${from.value}`)}&body=${encodeURIComponent(`${message.value}\n\n${from.value}`.replace(/\n/g, '\r\n'))}`;
  });

  /* ---------- Layout ---------- */

  snap();
  document.fonts.ready.then(() => {
    snap();
    redraw(900);
    let width = innerWidth;
    new ResizeObserver(() => {
      if (innerWidth !== width) { width = innerWidth; snap(); }
      redraw();
    }).observe(document.body);
  });
})();
