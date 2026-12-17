/* Shared browser helpers for the big screen and the phones. */
(function () {
  'use strict';

  const NP = (window.NP = {});

  /** Tiny DOM builder: h('div', { class: 'x', onclick }, 'text', child). Strings become text nodes (never HTML). */
  NP.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };

  // ---- Game clock (server time that stands still while paused) ----
  let clockBase = 0;
  let clockAt = performance.now();
  let paused = false;
  NP.syncClock = (clock, isPaused) => {
    clockBase = clock;
    clockAt = performance.now();
    paused = !!isPaused;
  };
  NP.now = () => (paused ? clockBase : clockBase + (performance.now() - clockAt));

  NP.fmtTime = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
  };

  /** Countdown text: <span data-deadline="..."> and shrinking bars: <div data-deadline data-duration data-kind="bar">. */
  const tickListeners = [];
  NP.onSecond = (fn) => tickListeners.push(fn);
  let lastSecond = null;
  function updateTimers() {
    const now = NP.now();
    document.querySelectorAll('[data-deadline]').forEach((el) => {
      const left = Number(el.dataset.deadline) - now;
      if (el.dataset.kind === 'bar') {
        const dur = Number(el.dataset.duration) || 1;
        el.style.transform = `scaleX(${Math.max(0, Math.min(1, left / dur))})`;
        el.classList.toggle('low', left < 5000);
      } else {
        const txt = NP.fmtTime(left);
        if (el.textContent !== txt) el.textContent = txt;
        el.classList.toggle('low', left <= 5000 && left > 0);
      }
    });
    const main = document.querySelector('[data-deadline][data-main]');
    if (main) {
      const s = Math.ceil((Number(main.dataset.deadline) - now) / 1000);
      if (s !== lastSecond) {
        lastSecond = s;
        tickListeners.forEach((fn) => fn(s));
      }
    }
  }
  setInterval(updateTimers, 100);
  NP.updateTimers = updateTimers;
  /** Re-point the on-screen timers at a changed deadline (e.g. after +1 minute). */
  NP.setDeadline = (deadline, duration) => {
    document.querySelectorAll('[data-deadline]').forEach((el) => {
      el.dataset.deadline = deadline;
      if (el.dataset.kind === 'bar') el.dataset.duration = duration;
    });
    updateTimers();
  };

  NP.timer = (deadline, extra = {}) => NP.h('span', { class: `timer ${extra.class || ''}`, 'data-deadline': deadline, 'data-main': extra.main ? '' : null }, '');
  NP.bar = (deadline, duration, cls = '') =>
    NP.h('div', { class: `bar ${cls}` }, NP.h('div', { class: 'bar-fill', 'data-kind': 'bar', 'data-deadline': deadline, 'data-duration': duration }));

  // ---- Networking ----
  NP.post = async (path, body) => {
    try {
      const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return await res.json();
    } catch {
      return { ok: false, error: 'network' };
    }
  };

  /** Live updates over Server-Sent Events, with automatic reconnects. */
  NP.connect = (urlFn, onMessage, onStatus) => {
    let es = null;
    let retry = null;
    const open = () => {
      if (es) es.close();
      es = new EventSource(urlFn());
      es.onopen = () => onStatus && onStatus(true);
      es.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.clock != null) NP.syncClock(msg.clock, msg.paused);
        onMessage(msg);
      };
      es.onerror = () => {
        onStatus && onStatus(false);
        if (es.readyState === 2) {
          clearTimeout(retry);
          retry = setTimeout(open, 2000);
        }
      };
    };
    open();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (!es || es.readyState === 2)) open();
    });
    return { reopen: open };
  };

  // ---- Screens: rebuilt when their key changes, otherwise updated in place ----
  NP.Stage = class Stage {
    constructor(root) {
      this.root = root;
      this.key = null;
      this.screen = null;
    }
    show(key, factory, state) {
      if (key !== this.key || !this.screen) {
        if (this.screen && this.screen.destroy) this.screen.destroy();
        this.key = key;
        this.root.replaceChildren();
        this.screen = factory();
        this.screen.mount(this.root, state);
      } else if (this.screen.update) {
        this.screen.update(state);
      }
      NP.updateTimers();
    }
  };

  /** A screen that simply re-renders on every update. */
  NP.simple = (render) => () => ({
    mount(root, s) { this.root = root; root.replaceChildren(render(s)); },
    update(s) { this.root.replaceChildren(render(s)); },
  });

  NP.toast = (text, kind = '') => {
    let box = document.getElementById('toasts');
    if (!box) {
      box = NP.h('div', { id: 'toasts' });
      document.body.append(box);
    }
    const t = NP.h('div', { class: `toast ${kind}` }, text);
    box.append(t);
    setTimeout(() => t.classList.add('out'), 1600);
    setTimeout(() => t.remove(), 2100);
  };

  NP.buzz = (pattern) => {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      /* not supported */
    }
  };

  // ---- Live drawing board (strokes in a 1000 x 750 coordinate space) ----
  NP.BOARD_W = 1000;
  NP.BOARD_H = 750;
  NP.DrawBoard = class DrawBoard {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.strokes = new Map();
      this.resize = this.resize.bind(this);
      window.addEventListener('resize', this.resize);
      requestAnimationFrame(this.resize);
    }
    destroy() { window.removeEventListener('resize', this.resize); }
    resize() {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width) return;
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.width * (NP.BOARD_H / NP.BOARD_W) * dpr);
      this.redraw();
    }
    scale() { return this.canvas.width / NP.BOARD_W; }
    clear() {
      this.strokes = new Map();
      this.redraw();
    }
    redraw() {
      const c = this.ctx;
      c.fillStyle = '#fffdf7';
      c.fillRect(0, 0, this.canvas.width, this.canvas.height);
      for (const s of this.strokes.values()) this.paint(s, s.pts, null);
    }
    paint(s, pts, from) {
      const c = this.ctx;
      const k = this.scale();
      c.strokeStyle = s.color;
      c.fillStyle = s.color;
      c.lineWidth = s.w * k;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      let started = false;
      if (from) {
        c.moveTo(from[0] * k, from[1] * k);
        started = true;
      }
      for (let i = 0; i < pts.length; i += 2) {
        if (!started) {
          c.moveTo(pts[i] * k, pts[i + 1] * k);
          started = true;
          if (pts.length === 2) {
            c.arc(pts[i] * k, pts[i + 1] * k, (s.w * k) / 2, 0, Math.PI * 2);
            c.fill();
            return;
          }
        } else c.lineTo(pts[i] * k, pts[i + 1] * k);
      }
      c.stroke();
    }
    add(sid, color, w, pts) {
      let s = this.strokes.get(sid);
      let from = null;
      if (!s) {
        s = { color, w, pts: [] };
        this.strokes.set(sid, s);
      } else if (s.pts.length >= 2) from = s.pts.slice(-2);
      s.pts.push(...pts);
      this.paint(s, pts, from);
    }
    apply(msg) {
      if (msg.op === 'clear') this.clear();
      else if (msg.op === 'add') this.add(msg.sid, msg.color, msg.w, msg.pts);
      else if (msg.op === 'sync') {
        this.strokes = new Map();
        for (const s of msg.strokes || []) this.strokes.set(s.sid, { color: s.color, w: s.w, pts: s.pts.slice() });
        this.redraw();
      }
    }
  };

  // ---- Falling snow ----
  NP.snow = (canvas, count) => {
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = canvas.getContext('2d');
    let flakes = [];
    const resize = () => {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        r: 1 + Math.random() * 3, s: 0.3 + Math.random() * 1.1, d: Math.random() * Math.PI * 2,
      }));
    };
    resize();
    addEventListener('resize', resize);
    const step = () => {
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (const f of flakes) {
        f.y += f.s;
        f.d += 0.01;
        f.x += Math.sin(f.d) * 0.4;
        if (f.y > canvas.height + 5) {
          f.y = -5;
          f.x = Math.random() * canvas.width;
        }
        c.beginPath();
        c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        c.fill();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  NP.plural = (n, word, many) => `${n} ${n === 1 ? word : many || `${word}s`}`;

  /** Letter-blank hint tiles, e.g. ["H___", "A____"]. */
  NP.hintNodes = (words) => words.map((w) => NP.h('div', { class: 'word' },
    Array.from(w).map((ch) => NP.h('span', { class: `ch ${/[_a-z0-9]/i.test(ch) ? '' : 'punct'}` }, ch === '_' ? '' : ch))));
  NP.TRIVIA_LETTERS = ['A', 'B', 'C', 'D'];
})();
