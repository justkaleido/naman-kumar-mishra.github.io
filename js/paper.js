/* The curling computer paper at the top of the page, drawn with plain WebGL 2.
   The white sheet lands flat exactly where the HTML sheet begins, so the two read
   as one piece of paper. All lengths below are in sheet widths unless noted. */
(() => {
  const root = document.documentElement;
  const canvas = document.getElementById('paper');
  const sheet = document.querySelector('.sheet.white');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) { root.classList.add('no-paper'); return; }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const BAR = 56, LINE = 28, LOG_LENGTH = BAR * 40;
  const RAD = Math.PI / 180;

  /* Each path is a list of [distance, lean, heading, roll] in degrees.
     Lean 0 runs straight up the screen and 90 runs straight away from the viewer.
     "wide" is the shape for a short, wide space and "tall" is the one for phones. */
  const WHITE = {
    wide: [[0, 0, 0, 0], [.02, 0, 0, 0], [.11, 74, 0, 0], [.26, 104, 4, 0], [.6, 76, 24, -10], [.95, 92, 54, -22], [1.35, 118, 62, -26], [1.8, 86, 30, -10], [2.3, 56, -14, 12], [2.8, 88, -50, 24], [3.4, 112, -54, 22], [4.4, 84, -20, 6], [6, 92, 10, 0], [7, 90, 10, 0]],
    tall: [[0, 0, 0, 0], [.02, 0, 0, 0], [.16, 70, 0, 0], [.36, 96, 4, 0], [.8, 50, 20, -10], [1.2, 90, 50, -26], [1.6, 122, 58, -28], [2.1, 70, 30, -10], [2.6, 30, -10, 10], [3.1, 80, -44, 26], [3.7, 116, -50, 24], [4.6, 80, -20, 6], [6, 92, 10, 0], [7, 90, 10, 0]],
  };
  const PINK = [[0, 88, 46, -20], [.5, 66, 50, -30], [1, 96, 52, -22], [1.5, 112, 44, -20], [2.1, 70, 24, -6], [2.9, 100, 0, 4], [4, 86, -10, 0], [6, 88, 0, 0]];
  const CANARY = [[0, 88, -46, 20], [.6, 66, -52, 30], [1.2, 100, -52, 22], [1.8, 110, -40, 18], [2.6, 70, -16, 4], [3.6, 98, 10, -4], [4.6, 86, 10, 0], [6, 88, 0, 0]];

  const mix = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* Smooth curve through the path's points */
  function along(keys, s) {
    const n = keys.length;
    if (s <= keys[0][0]) return keys[0].slice(1);
    if (s >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0;
    while (keys[i + 1][0] < s) i++;
    const a = keys[i], b = keys[i + 1], before = keys[i - 1], after = keys[i + 2];
    const h = b[0] - a[0], t = (s - a[0]) / h, t2 = t * t, t3 = t2 * t;
    return [1, 2, 3].map(k => {
      const m0 = before ? (b[k] - before[k]) / (b[0] - before[0]) : 0;
      const m1 = after ? (after[k] - a[k]) / (after[0] - a[0]) : 0;
      return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * m1;
    });
  }

  /* ---------- What is printed on the paper ---------- */

  const SUITES = ['ledger', 'settlement', 'fx_rates', 'payments', 'statements', 'limits', 'margin', 'orders', 'reports'];
  const TESTS = ['balances_match', 'date_rolls_over_weekend', 'rate_rounds_half_even', 'duplicate_is_rejected', 'totals_match_source', 'limit_is_enforced', 'order_is_accepted', 'retry_is_idempotent', 'schema_matches', 'row_counts_match', 'null_amount_is_rejected', 'cutoff_is_respected', 'fees_add_up', 'refund_posts', 'report_is_sent', 'lock_expires', 'zero_is_allowed'];

  function printLog(width, strip, scale, topCopy) {
    const c = document.createElement('canvas');
    c.width = Math.round(width * scale);
    c.height = Math.round(LOG_LENGTH * scale);
    const x = c.getContext('2d');
    x.scale(c.width / width, scale);
    x.fillStyle = '#fbfcff';
    x.fillRect(0, 0, width, LOG_LENGTH);
    x.fillStyle = '#e9eefc';
    for (let y = BAR; y < LOG_LENGTH; y += BAR * 2) x.fillRect(strip, y, width - strip * 2, BAR);

    const narrow = width < 700, size = narrow ? Math.min(12.5, width * .0355) : 14;
    const left = strip + (narrow ? 16 : 48), right = width - left;
    let seed = 11;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const pick = list => list[Math.floor(random() * list.length)];
    const fails = [];
    let clock = 9067 - LOG_LENGTH / LINE * 5;
    x.textBaseline = 'middle';
    x.font = `450 ${size}px Martian, monospace`;
    /* Phones print only the names that fit, and no name comes twice in a row */
    const tests = TESTS.filter(name => !narrow || x.measureText(`00:00:00 PASS test_${name}`).width < right - left);
    let last = 0;
    const nextTest = () => tests[last = (last + 1 + Math.floor(random() * (tests.length - 1))) % tests.length];
    x.save();
    x.beginPath();
    x.rect(0, 0, right, LOG_LENGTH);
    x.clip();
    for (let y = LINE / 2; y < LOG_LENGTH; y += LINE) {
      clock += 1 + Math.floor(random() * 8);
      const fail = random() < .06 && y < LOG_LENGTH - BAR * 2;
      const time = [clock / 3600, clock / 60 % 60, clock % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
      const text = `${time} ${fail ? 'FAIL' : 'PASS'} ${narrow ? '' : `tests/${pick(SUITES)} `}test_${nextTest()}`;
      x.font = `${fail ? 800 : 450} ${size}px Martian, monospace`;
      x.fillStyle = topCopy ? (fail ? '#1b1e5c' : '#1b1e5ccc') : '#2b2e8f70';
      x.fillText(text, left, y);
      if (fail) fails.push([y, x.measureText(text).width]);
      if (!narrow) {
        x.textAlign = 'right';
        x.fillText((random() * 4).toFixed(2) + 's', right, y);
        x.textAlign = 'left';
      }
    }
    x.restore();
    if (topCopy) {
      x.strokeStyle = '#e63a12';
      x.lineWidth = 3;
      x.lineCap = 'round';
      for (const [y, w] of fails) x.stroke(new Path2D(window.penCircle(left - 14, y - 15, Math.min(w, right - left) + 28, 30, y)));
    }

    /* Tear lines and real holes */
    x.strokeStyle = '#1b1e5c38';
    x.lineWidth = 1;
    x.setLineDash([3, 3]);
    for (const lx of [strip + .5, width - strip - .5]) { x.beginPath(); x.moveTo(lx, 0); x.lineTo(lx, LOG_LENGTH); x.stroke(); }
    x.globalCompositeOperation = 'destination-out';
    for (let y = BAR / 2; y < LOG_LENGTH; y += BAR) for (const hx of [strip / 2, width - strip / 2]) {
      x.beginPath();
      x.arc(hx, y, narrow ? 5 : 7, 0, 7);
      x.fill();
    }
    return c;
  }

  /* ---------- WebGL plumbing ---------- */

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n' + source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }

  const paint = program(`
    layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec3 print;
    uniform mat4 view, light; out vec3 n, at, uv; out vec4 lit;
    void main() { n = normal; at = position; uv = print; lit = light * vec4(position, 1.); gl_Position = view * vec4(position, 1.); }`, `
    in vec3 n, at, uv; in vec4 lit; out vec4 color;
    uniform sampler2D ink; uniform sampler2DShadow shadow; uniform vec3 sun, eye, stock, shade;
    void main() {
      vec4 t = texture(ink, uv.xy);
      float cover = clamp((t.a - .5) / max(fwidth(t.a), .001) + .5, 0., 1.);
      vec3 N = normalize(n);
      bool front = dot(N, eye - at) > 0.;
      if (!front) N = -N;
      vec3 base = t.rgb / max(t.a, .001);
      if (!front) base = mix(vec3(.965, .972, 1.), base, .16);
      vec3 q = lit.xyz * .5 + .5;
      vec2 px = 1.8 / vec2(textureSize(shadow, 0));
      float open = 0.;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) open += texture(shadow, vec3(q.xy + vec2(i, j) * px, q.z - .0016));
      float d = dot(N, sun);
      float e = .34 + .74 * max(d, 0.) * mix(.18, 1., open / 9.) + .42 * max(-d, 0.);
      e = mix(1., e, smoothstep(0., .34, uv.z)); /* flat and fully lit where it meets the page */
      color = vec4(base * stock * mix(shade, vec3(1.), min(e, 1.)), 1.) * cover;
    }`);

  const depth = program(`
    layout(location=0) in vec3 position; layout(location=2) in vec3 print; uniform mat4 light; out vec2 uv;
    void main() { uv = print.xy; gl_Position = light * vec4(position, 1.); }`, `
    in vec2 uv; uniform sampler2D ink; void main() { if (texture(ink, uv).a < .5) discard; }`);

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function inkTexture(source, texture) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  const topInk = gl.createTexture(), copyInk = gl.createTexture();

  const SHADOW = innerWidth < 760 ? 1024 : 2048;
  const shadowMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shadowPass = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowPass);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  function ply(options) {
    const { rows, cols, length } = options, count = (rows + 1) * (cols + 1);
    /* Rows sit close together near the viewer and further apart in the distance */
    const distances = Array.from({ length: rows + 1 }, (_, i) => length * (.15 * i / rows + .85 * (i / rows) ** 2));
    const index = new Uint16Array(rows * cols * 6);
    for (let i = 0, k = 0; i < rows; i++) for (let j = 0; j < cols; j++, k += 6) {
      const a = i * (cols + 1) + j, b = a + cols + 1;
      index.set([a, a + 1, b, b, a + 1, b + 1], k);
    }
    const vao = gl.createVertexArray(), vertices = gl.createBuffer(), data = new Float32Array(count * 9);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.bindVertexArray(null);
    return { ...options, distances, vao, vertices, data, size: 0, lift: new Float32Array(count), speed: new Float32Array(count) };
  }

  const white = ply({ rows: 280, cols: 12, length: 7, phase: 0, ink: topInk, stock: [1, 1, 1], shade: [.27, .29, .64] });
  const pink = ply({ rows: 160, cols: 6, length: 6, phase: 2, ink: copyInk, stock: [1, .70, .78], shade: [.80, .38, .62] });
  const canary = ply({ rows: 160, cols: 6, length: 6, phase: 4, ink: copyInk, stock: [1, .86, .36], shade: [.90, .60, .30] });
  const plies = [canary, pink, white];

  /* ---------- Shape ---------- */

  let W, H, S, middle, land, up; /* canvas size, sheet width, its middle and landing line, and the eye's height above that line, in px */
  let tall, low;                 /* how tall the space is: tall goes 0 to 1 for phones, low falls below 1 in short windows */

  function measure() {
    const box = sheet.getBoundingClientRect();
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    /* Browsers paint the sheet's edges on whole screen pixels, so use the same ones */
    const pixel = v => Math.round(v * devicePixelRatio) / devicePixelRatio;
    S = pixel(box.right) - pixel(box.left);
    middle = (pixel(box.right) + pixel(box.left)) / 2;
    land = pixel(box.top + scrollY);
    const room = (land - 60) / S;
    tall = clamp((room - .375) / .5, 0, 1);
    low = clamp(room / .375, .4, 1);
    up = S * mix(.335 * low, .775, tall);
    /* In a short window the paper bends sooner and runs flatter, so its curls still fit */
    const flatten = keys => keys.map(([s, lean, heading, roll]) => [s < .3 ? s * low : s, s < .1 ? lean : 90 - (90 - lean) * low, heading, roll * low]);
    white.keys = flatten(WHITE.wide.map((w, i) => w.map((v, k) => mix(v, WHITE.tall[i][k], tall))));
    white.start = [0, 0, 0];
    pink.keys = flatten(PINK);
    pink.start = [mix(-1.9, -1.5, tall), mix(-.064 * low, .175, tall), mix(-1.1, -.8, tall)];
    /* The yellow copy comes in from the right. Phones have no room there, so it rises above the pink one instead */
    const roomy = W / S > 1.2;
    canary.keys = flatten(roomy ? CANARY : PINK);
    canary.start = roomy ? [mix(2.2, 1.6, tall), mix(-.044 * low, .275, tall), mix(-1.5, -1.4, tall)]
      : [pink.start[0], pink.start[1] + mix(.12 * low, .325, tall), mix(-1.9, -1.6, tall)];
  }

  function shape(p, time, sway) {
    const { rows, cols, data, lift, distances } = p;
    /* The white sheet starts just below the landing line, hidden behind the page. On wide
       screens the copies start further out so their cut ends stay out of sight. */
    const extra = p === white ? 8 / S : .2 + 1.4 * Math.max(0, W / S - 1.4);
    let x = p.start[0], y = p.start[1], z = p.start[2];
    for (let i = 0; i <= rows; i++) {
      const s = distances[i] - extra, step = i < rows ? distances[i + 1] - distances[i] : 0;
      let [lean, heading, roll] = along(p.keys, s);
      const loose = p === white ? clamp((s - .12) * 2, 0, 1) : 1, wave = sway * loose; /* held still where it lands */
      lean += wave * (Math.sin(s * 5.2 - time * .9 + p.phase) + .5 * Math.sin(s * 9.1 - time * 1.3 + p.phase * 2));
      roll += wave * .8 * Math.sin(s * 3.7 - time * .6 + p.phase);
      const sl = Math.sin(lean * RAD), cl = Math.cos(lean * RAD), sh = Math.sin(heading * RAD), ch = Math.cos(heading * RAD), sr = Math.sin(roll * RAD), cr = Math.cos(roll * RAD);
      const tx = sl * sh, ty = cl, tz = -sl * ch;                                    /* direction of travel */
      const nx = -sh * cl, ny = sh * tx - ch * tz, nz = ch * cl;                     /* straight out of the paper */
      const bx = ch * cr + nx * sr, by = ny * sr, bz = sh * cr + nz * sr;            /* across the paper */
      const ox = by * tz - bz * ty, oy = bz * tx - bx * tz, oz = bx * ty - by * tx;
      if (i === 0 && extra) { x -= tx * extra; y -= ty * extra; z -= tz * extra; }
      for (let j = 0; j <= cols; j++) {
        const o = (i * (cols + 1) + j), k = o * 9, across = j / cols - .5, up = lift[o] * loose;
        data[k] = (x + bx * across + ox * up) * S;
        data[k + 1] = (y + by * across + oy * up) * S;
        data[k + 2] = (z + bz * across + oz * up) * S;
        data[k + 6] = j / cols;
        data[k + 7] = -s * S / LOG_LENGTH;
        data[k + 8] = p === white ? s : 1;
      }
      x += tx * step; y += ty * step; z += tz * step;
    }
    /* Normals from the finished surface, so ripples catch the light */
    const w = (cols + 1) * 9;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const k = i * w + j * 9, l = j ? k - 9 : k, r = j < cols ? k + 9 : k, d = i ? k - w : k, u = i < rows ? k + w : k;
      const ax = data[r] - data[l], ay = data[r + 1] - data[l + 1], az = data[r + 2] - data[l + 2];
      const cx = data[u] - data[d], cy = data[u + 1] - data[d + 1], cz = data[u + 2] - data[d + 2];
      data[k + 3] = ay * cz - az * cy;
      data[k + 4] = az * cx - ax * cz;
      data[k + 5] = ax * cy - ay * cx;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, p.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }

  /* ---------- Ripples under the pointer ---------- */

  const pointer = { x: 0, y: 0, push: 0 };
  addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY + scrollY, moved = Math.hypot(x - pointer.x, y - pointer.y);
    pointer.x = x;
    pointer.y = y;
    if (y > H) return;
    pointer.push = clamp(pointer.push + moved * .012, 0, 1);
    stir();
  }, { passive: true });
  addEventListener('scroll', () => stir(), { passive: true });

  function push(row, col, force) {
    const w = white.cols + 1;
    for (let i = Math.max(4, row - 7); i <= Math.min(white.rows, row + 7); i++) for (let j = 0; j < w; j++) {
      const a = (i - row) / 3, b = (j - col) / 1.6;
      white.speed[i * w + j] += force * Math.exp(-a * a - b * b);
    }
  }

  function underPointer(distance, eye) {
    const { data, rows, cols } = white, reach = (S * .05) ** 2;
    for (let i = 4; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const k = (i * (cols + 1) + j) * 9, f = distance / (distance - data[k + 2]);
      const dx = middle + data[k] * f - pointer.x, dy = eye - (data[k + 1] - (land - eye)) * f - pointer.y;
      if (dx * dx + dy * dy < reach) return [i, j];
    }
  }

  /* One step of the ripples. Returns how much is still moving. */
  function ripple() {
    const { lift, speed, rows, cols } = white, w = cols + 1;
    let most = 0;
    for (let i = 4; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const o = i * w + j, h = lift[o];
      const pull = lift[o - w] + (i < rows ? lift[o + w] : h) - 2 * h + .15 * ((j ? lift[o - 1] : h) + (j < cols ? lift[o + 1] : h) - 2 * h);
      speed[o] = (speed[o] + pull * .3 - h * .004) * .982;
      most = Math.max(most, Math.abs(speed[o]));
    }
    for (let o = 4 * w; o < lift.length; o++) lift[o] += speed[o];
    return most;
  }

  /* ---------- Drawing ---------- */

  const multiply = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) o[c * 4 + r] += a[i * 4 + r] * b[c * 4 + i];
    return o;
  };
  const SUN = [-.45, .75, .48].map(v => v / Math.hypot(.45, .75, .48));

  /* shown is how much of each sheet has unrolled so far, and sharpness is the share of
     the screen's pixels to draw, both 0 to 1 */
  function draw(time, sway, shown = 1, sharpness = 1) {
    const ratio = Math.min(devicePixelRatio, 2) * sharpness;
    const cw = Math.round(W * ratio), ch = Math.round(H * ratio);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }

    for (const p of plies) {
      shape(p, time, sway);
      p.size = p.cols * 6 * (shown < 1 ? p.distances.filter(d => d < shown * p.length).length : p.rows);
    }

    /* The origin is the middle of the landing line, one unit is one CSS pixel, and
       the plane z = 0 maps straight onto the page. The eye looks from higher up. */
    const far = S * 9, near = S * .03, distance = S * mix(.865, 1.12, tall), eye = land - up;
    const lens = new Float32Array([2 * distance / W, 0, 0, 0, 0, 2 * distance / H, 0, 0, 1 - 2 * middle / W, 2 * eye / H - 1, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    const view = multiply(lens, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -up, -distance, 1]));
    const [sx, sy, sz] = SUN, m = Math.hypot(sx, sz), rx = [sz / m, 0, -sx / m], ry = [-sx * sy / m, m, -sz * sy / m];
    const target = [0, up - .27 * S, -1.83 * S], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], reach = 1 / (3.08 * S);
    const light = new Float32Array([
      rx[0] * reach, ry[0] * reach, -sx * reach / 2, 0, rx[1] * reach, ry[1] * reach, -sy * reach / 2, 0, rx[2] * reach, ry[2] * reach, -sz * reach / 2, 0,
      -dot(rx, target) * reach, -dot(ry, target) * reach, dot(SUN, target) * reach / 2, 1]);

    gl.enable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowPass);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    gl.useProgram(depth.p);
    gl.uniformMatrix4fv(depth.at.light, false, light);
    gl.uniform1i(depth.at.ink, 0);
    for (const p of plies) { gl.bindTexture(gl.TEXTURE_2D, p.ink); gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.size, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(paint.p);
    gl.uniformMatrix4fv(paint.at.view, false, view);
    gl.uniformMatrix4fv(paint.at.light, false, light);
    gl.uniform3fv(paint.at.sun, SUN);
    gl.uniform3f(paint.at.eye, 0, up, distance);
    gl.uniform1i(paint.at.ink, 0);
    gl.uniform1i(paint.at.shadow, 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.activeTexture(gl.TEXTURE0);
    for (const p of plies) {
      gl.bindTexture(gl.TEXTURE_2D, p.ink);
      gl.uniform3fv(paint.at.stock, p.stock);
      gl.uniform3fv(paint.at.shade, p.shade);
      gl.bindVertexArray(p.vao);
      gl.drawElements(gl.TRIANGLES, p.size, gl.UNSIGNED_SHORT, 0);
      if (p === canary) gl.clear(gl.DEPTH_BUFFER_BIT); /* the other two always pass in front of it */
    }
    gl.bindVertexArray(null);
    return [distance, eye];
  }

  /* ---------- Running ---------- */

  const SWAY = 4, UNROLL = 2400;
  let ready = false, visible = true, request = 0, last = 0, printedFor = '';
  let unrolled = 0, clock = 0, energy = 1, rippling = 0, owed = 0; /* the paper's motion */
  let slow = 0, sharpness = 1, frozen = false;                     /* how the device copes with it */

  function print() {
    measure();
    const strip = parseFloat(getComputedStyle(sheet).getPropertyValue('--strip'));
    const key = `${Math.round(S)} ${strip}`;
    if (key === printedFor) return;
    printedFor = key;
    const scale = Math.min(Math.min(devicePixelRatio, 2) * 1.15, 4096 / LOG_LENGTH, 2048 / S);
    inkTexture(printLog(S, strip, scale, true), topInk);
    inkTexture(printLog(S, strip, Math.min(scale, 1), false), copyInk);
  }

  /* The paper unrolls, sways and comes to rest. Moving the pointer over it or scrolling
     past it stirs it again. */
  function frame(now) {
    request = 0;
    const delta = Math.min(now - last, 100);
    last = now;
    unrolled = Math.min(1, unrolled + delta / UNROLL);
    if (unrolled === 1) energy *= Math.exp(-delta / 1800);
    clock += delta / 1000 * energy;
    const [distance, eye] = draw(clock, SWAY * (1 + 1.8 * (1 - unrolled) ** 1.5), unrolled * unrolled * (3 - 2 * unrolled), sharpness);

    if (pointer.push > .02) {
      const hit = underPointer(distance, eye);
      if (hit) push(hit[0], hit[1], pointer.push * .006);
      pointer.push *= .8;
    }
    for (owed += delta; owed >= 16; owed -= 16) rippling = ripple();

    /* Give up some sharpness, and then the motion, before giving up a smooth page */
    slow = slow * .9 + (delta > 90 ? .3 : delta > 40 ? .1 : 0);
    if (slow > .6) {
      slow = 0;
      if (sharpness > .5) sharpness -= .25;
      else frozen = true;
    }
    if (frozen || unrolled < 1 || energy > .01 || pointer.push > .02 || rippling > 1e-5) run();
    else if (sharpness < 1) draw(clock, SWAY);
  }

  function run() {
    if (!ready || request) return;
    if (still.matches || frozen) draw(0, SWAY);
    else if (visible) request = requestAnimationFrame(frame);
  }

  function stir() {
    if (!visible) return;
    if (!request) last = performance.now();
    energy = Math.min(1, energy + .08);
    if (!still.matches && !frozen) run();
  }

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; last = performance.now(); if (visible) run(); }).observe(canvas);
  still.addEventListener('change', run);

  Promise.all(['450 14px Martian', '800 14px Martian'].map(f => document.fonts.load(f))).catch(() => { }).then(() => {
    print();
    ready = true;
    last = performance.now();
    run();
    let wait;
    const resized = new ResizeObserver(() => {
      measure();
      run();
      clearTimeout(wait);
      wait = setTimeout(() => { print(); run(); }, 200);
    });
    resized.observe(sheet);
    resized.observe(canvas);
  });

  canvas.addEventListener('webglcontextlost', () => { ready = false; root.classList.add('no-paper'); });
})();
