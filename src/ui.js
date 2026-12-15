// UI building blocks for the side panel.
// refreshAll() re-syncs every control from state (after reset / loading a scene),
// refreshLive() updates cheap header bits (swatches, switches) after every change.

const refreshers = [];
const live = [];

export function refreshAll() {
  for (const r of refreshers) r();
  refreshLive();
}
export function refreshLive() {
  for (const r of live) r();
}
export function onLive(fn) {
  live.push(fn);
  fn();
}
export function onRefresh(fn) {
  refreshers.push(fn);
}

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Inline SVG icons (no glyph arrows / emoji in the UI)
const ICONS = {
  chevron: '<path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  download: '<path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  picker: '<path d="M10.2 2.8a1.9 1.9 0 0 1 2.7 2.7l-1.3 1.3.6.6-1 1-.6-.6-4.9 4.9H3.8v-1.9l4.9-4.9-.6-.6 1-1 .6.6z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
  palette: '<path d="M8 2a6 6 0 0 0 0 12c.9 0 1.3-.6 1.1-1.3-.3-.9.2-1.7 1.1-1.7H12a2 2 0 0 0 2-2A6 6 0 0 0 8 2z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="5.2" cy="7" r="1" fill="currentColor"/><circle cx="7.6" cy="4.8" r="1" fill="currentColor"/><circle cx="10.6" cy="5.6" r="1" fill="currentColor"/>',
  front: '<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/>',
  reset: '<path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3M3.5 2.8v2.4h2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  upload: '<path d="M8 10.5V3M4.8 6 8 2.8 11.2 6M3 13h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  save: '<path d="M3 2.5h8l2 2v9H3z M5.5 2.5v3h4v-3 M5 13.5v-4h6v4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
};

export function icon(name, size = 16) {
  const s = el('span', 'ico');
  s.innerHTML = `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${ICONS[name]}</svg>`;
  return s;
}

export function button(parent, text, onClick, { cls = '', ico = null, title = '' } = {}) {
  const b = el('button', `btn ${cls}`.trim());
  b.type = 'button';
  if (ico) b.append(icon(ico));
  if (text) b.append(el('span', null, text));
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  if (parent) parent.append(b);
  return b;
}

// ---------------------------------------------------------------------------
// UI preferences (open sections, drawer) - separate from the scene state
// ---------------------------------------------------------------------------

const UI_KEY = 'swiatlocien-ui';
let uiPrefs = {};
try { uiPrefs = JSON.parse(localStorage.getItem(UI_KEY) || '{}'); } catch { uiPrefs = {}; }
if (!uiPrefs || typeof uiPrefs !== 'object') uiPrefs = {};
if (!uiPrefs.open || typeof uiPrefs.open !== 'object') uiPrefs.open = {};

function saveUi() {
  try { localStorage.setItem(UI_KEY, JSON.stringify(uiPrefs)); } catch { /* ignore */ }
}
export function uiPref(k, v) {
  if (v === undefined) return uiPrefs[k];
  uiPrefs[k] = v;
  saveUi();
  return v;
}

// ---------------------------------------------------------------------------
// Collapsible section ("slot"): header = chevron + title [+ colour swatch] [+ on/off switch]
// ---------------------------------------------------------------------------

export function section(parent, id, title, { open = false, swatch = null, toggle = null } = {}) {
  const sec = el('section', 'sec');
  sec.dataset.id = id;
  const head = el('div', 'sec-h');
  const btn = el('button', 'sec-t');
  btn.type = 'button';
  btn.append(icon('chevron', 14), el('span', 'sec-title', title));
  head.append(btn);
  let sw = null;
  if (swatch) {
    sw = el('span', 'sec-sw');
    sw.setAttribute('aria-hidden', 'true');
    head.append(sw);
  }
  if (toggle) head.append(switchEl(`${title}: włącz / wyłącz`, toggle).el);
  const body = el('div', 'sec-b');
  body.id = `sec-${id}`;
  btn.setAttribute('aria-controls', body.id);
  sec.append(head, body);
  parent.append(sec);

  const setOpen = (o, persist = true) => {
    sec.classList.toggle('open', o);
    btn.setAttribute('aria-expanded', String(o));
    body.hidden = !o;
    if (persist) { uiPrefs.open[id] = o; saveUi(); }
  };
  setOpen(id in uiPrefs.open ? !!uiPrefs.open[id] : open, false);
  btn.addEventListener('click', () => setOpen(!sec.classList.contains('open')));
  onLive(() => {
    if (sw) sw.style.background = swatch();
    if (toggle) sec.classList.toggle('off', !toggle.get());
  });
  return { sec, body, setOpen };
}

// ---------------------------------------------------------------------------
// Switch, toggle row, chip, segmented control
// ---------------------------------------------------------------------------

export function switchEl(label, { get, set }) {
  const b = el('button', 'switch');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', label);
  b.append(el('span', 'knob'));
  const refresh = () => b.setAttribute('aria-checked', String(!!get()));
  b.addEventListener('click', (e) => { e.stopPropagation(); set(!get()); refresh(); });
  refresh();
  refreshers.push(refresh);
  return { el: b, refresh };
}

export function toggleRow(parent, label, opts) {
  const row = el('div', 'row trow');
  const lab = el('span', 'lab', label);
  const sw = switchEl(label, opts);
  lab.addEventListener('click', () => sw.el.click());
  row.append(lab, sw.el);
  parent.append(row);
  return { row, refresh: sw.refresh };
}

export function chip(parent, label, { get, set, title = '' }) {
  const b = el('button', 'chip', label);
  b.type = 'button';
  if (title) b.title = title;
  const refresh = () => b.setAttribute('aria-pressed', String(!!get()));
  b.addEventListener('click', () => { set(!get()); refresh(); });
  refresh();
  refreshers.push(refresh);
  parent.append(b);
  return { el: b, refresh };
}

export function segmented(parent, label, { options, get, set, titles = {}, cls = '' }) {
  const wrap = el('div', cls ? `seg ${cls}` : 'seg');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', label);
  wrap.style.setProperty('--n', options.length);
  const btns = options.map(([value, text]) => {
    const b = el('button', null, text);
    b.type = 'button';
    if (titles[value]) b.title = titles[value];
    b.addEventListener('click', () => { set(value); refresh(); });
    wrap.append(b);
    return [value, b];
  });
  const refresh = () => {
    const cur = get();
    for (const [v, b] of btns) b.setAttribute('aria-pressed', String(v === cur));
  };
  refresh();
  refreshers.push(refresh);
  parent.append(wrap);
  return { el: wrap, refresh };
}

// ---------------------------------------------------------------------------
// Blade slider: label and value inside the bar.
// Drag sideways = change (Shift = fine), arrows = step, mouse click / Enter = type a number,
// touch / pen tap = jump to that spot.
// ---------------------------------------------------------------------------

export function blade(parent, label, {
  min, max, step, get, set, scale = 1, unit = '', decimals = null, fmt = null, register = true, title = '',
}) {
  const b = el('div', 'blade');
  b.tabIndex = 0;
  b.setAttribute('role', 'slider');
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-valuemin', String(min));
  b.setAttribute('aria-valuemax', String(max));
  b.title = title || 'Przeciągnij w bok (Shift = dokładniej). Kliknij, żeby wpisać liczbę.';
  const fill = el('div', 'fill');
  const lab = el('span', 'bl', label);
  const val = el('span', 'bv');
  b.append(fill, lab, val);
  parent.append(b);

  const dec = decimals ?? Math.max(0, (String(step * scale).split('.')[1] || '').length);
  const stepDec = (String(step).split('.')[1] || '').length;
  const snap = (v) => Number(clamp(Math.round((v - min) / step) * step + min, min, max).toFixed(stepDec + 2));
  const bipolar = min < 0 && max > 0;
  const text = (v) => (fmt ? fmt(v) : `${(v * scale).toFixed(dec)}${unit}`);
  let cur = NaN;
  let editing = false;

  function show(v) {
    cur = v;
    const p = (v - min) / (max - min);
    if (bipolar) {
      const z = -min / (max - min);
      fill.style.left = `${Math.min(p, z) * 100}%`;
      fill.style.width = `${Math.abs(p - z) * 100}%`;
    } else {
      fill.style.left = '0';
      fill.style.width = `${p * 100}%`;
    }
    val.textContent = text(v);
    b.setAttribute('aria-valuenow', String(v));
    b.setAttribute('aria-valuetext', val.textContent);
  }
  function commit(v) {
    v = snap(v);
    if (v !== cur) { set(v); show(v); }
  }

  let drag = null;
  b.addEventListener('pointerdown', (e) => {
    if (editing || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { x: e.clientX, v: cur, moved: false, type: e.pointerType, shift: e.shiftKey };
    b.setPointerCapture(e.pointerId);
  });
  b.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (e.shiftKey !== drag.shift) { drag.x = e.clientX; drag.v = cur; drag.shift = e.shiftKey; }
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 4) return;
      drag.moved = true;
      drag.x = e.clientX;
      b.classList.add('drag');
      return;
    }
    commit(drag.v + (dx / b.clientWidth) * (max - min) * (e.shiftKey ? 0.1 : 1));
  });
  b.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    b.classList.remove('drag');
    if (d.moved) return;
    if (d.type === 'mouse') startEdit();
    else {
      const r = b.getBoundingClientRect();
      commit(min + ((e.clientX - r.left) / r.width) * (max - min));
    }
  });
  b.addEventListener('pointercancel', () => { drag = null; b.classList.remove('drag'); });
  b.addEventListener('keydown', (e) => {
    if (editing) return;
    const big = Math.max(step, Math.round((max - min) / 50 / step) * step);
    const d = e.shiftKey ? step : big;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') commit(cur + d);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') commit(cur - d);
    else if (e.key === 'Home') commit(min);
    else if (e.key === 'End') commit(max);
    else if (e.key === 'Enter') startEdit();
    else return;
    e.preventDefault();
  });

  function startEdit() {
    editing = true;
    const inp = el('input', 'bedit');
    inp.type = 'text';
    inp.inputMode = 'decimal';
    inp.value = (cur * scale).toFixed(dec);
    inp.setAttribute('aria-label', label);
    b.append(inp);
    inp.focus();
    inp.select();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      editing = false;
      if (ok) {
        const v = parseFloat(inp.value.replace(',', '.'));
        if (Number.isFinite(v)) commit(v / scale);
      }
      inp.remove();
      b.focus();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') finish(false);
    });
    inp.addEventListener('blur', () => finish(true));
  }

  const refresh = () => { if (!editing && !drag) show(get()); };
  show(get());
  if (register) refreshers.push(refresh);
  return { el: b, refresh };
}

// ---------------------------------------------------------------------------
// Colour: HSB helpers + field (swatch + hex) + custom picker popover
// ---------------------------------------------------------------------------

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
}
export function rgbToHsb(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max ? (d / max) * 100 : 0, max * 100];
}
export function hsbToRgb(h, s, v) {
  s /= 100; v /= 100;
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

const RECENT_KEY = 'swiatlocien-kolory';
function loadRecent() {
  try {
    const a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(a) ? a.filter(isHex).slice(0, 14) : [];
  } catch { return []; }
}
function pushRecent(hex) {
  const a = [hex, ...loadRecent().filter((x) => x !== hex)].slice(0, 14);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(a)); } catch { /* ignore */ }
}

export function colorField(parent, label, { get, set }) {
  const row = el('div', 'row crow');
  const lab = el('span', 'lab', label);
  const sw = el('button', 'swatch');
  sw.type = 'button';
  sw.setAttribute('aria-label', `${label}: otwórz wybór koloru`);
  const txt = el('input', 'hex');
  txt.type = 'text';
  txt.maxLength = 7;
  txt.spellcheck = false;
  txt.setAttribute('aria-label', `${label}: kod HEX`);
  row.append(lab, sw, txt);
  parent.append(row);
  const refresh = () => {
    sw.style.background = get();
    if (document.activeElement !== txt) txt.value = get();
  };
  sw.addEventListener('click', () => openPicker(sw, label, get, (v) => { set(v); refresh(); }));
  txt.addEventListener('change', () => {
    let v = txt.value.trim();
    if (!v.startsWith('#')) v = `#${v}`;
    if (isHex(v)) { set(v.toLowerCase()); pushRecent(v.toLowerCase()); }
    txt.value = get();
    refresh();
  });
  refresh();
  refreshers.push(refresh);
  return { row, refresh };
}

let picker = null;

function buildPicker() {
  const pop = el('div', 'picker');
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  const title = el('div', 'pk-title');
  const titleRow = el('div', 'pk-trow');
  const modeSeg = el('div', 'seg pk-mode');
  modeSeg.setAttribute('role', 'group');
  modeSeg.setAttribute('aria-label', 'Wygląd próbnika');
  modeSeg.style.setProperty('--n', 2);
  const modeBtns = [['wheel', 'Koło'], ['square', 'Kwadrat']].map(([v, t]) => {
    const b = el('button', null, t);
    b.type = 'button';
    b.addEventListener('click', () => { uiPref('pickerMode', v); P.applyMode(); P.sync(true); });
    modeSeg.append(b);
    return [v, b];
  });
  titleRow.append(title, modeSeg);
  // colour wheel: hue ring + saturation / brightness square inside (like the Photoshop wheel)
  const wheelWrap = el('div', 'pk-wheel');
  const wheel = document.createElement('canvas');
  const ringDot = el('div', 'pk-dot');
  const sqDot = el('div', 'pk-dot');
  wheelWrap.append(wheel, ringDot, sqDot);
  const svWrap = el('div', 'pk-sv');
  const sv = document.createElement('canvas');
  const svDot = el('div', 'pk-dot');
  svWrap.append(sv, svDot);
  const hueWrap = el('div', 'pk-hue');
  const hueDot = el('div', 'pk-hdot');
  hueWrap.append(hueDot);
  const prev = el('div', 'pk-prev');
  const prevOld = el('button', 'pk-old');
  prevOld.type = 'button';
  prevOld.title = 'Kolor przed zmianą - kliknij, żeby wrócić';
  const prevNew = el('div', 'pk-new');
  prev.append(prevOld, prevNew);
  const fields = el('div', 'pk-fields');
  const hexIn = el('input', 'hex');
  hexIn.type = 'text';
  hexIn.maxLength = 7;
  hexIn.spellcheck = false;
  hexIn.setAttribute('aria-label', 'Kod HEX');
  const recentLab = el('div', 'pk-sub', 'Ostatnie');
  const recent = el('div', 'pk-recent');
  const foot = el('div', 'pk-foot');
  pop.append(titleRow, wheelWrap, svWrap, hueWrap, fields, prev, recentLab, recent, foot);
  document.body.append(pop);

  const P = { pop, title, h: 0, s: 0, v: 0, cb: null, get: null, anchor: null, orig: '#000000' };

  // exact hex as given (HSB is rounded); dropped as soon as anything is changed
  P.exact = null;
  P.hex = () => P.exact || rgbToHex(...hsbToRgb(P.h, P.s, P.v));
  P.bH = blade(fields, 'Odcień', { min: 0, max: 360, step: 1, unit: '°', register: false, get: () => P.h, set: (x) => { P.h = x; emit(); } });
  P.bS = blade(fields, 'Nasycenie', { min: 0, max: 100, step: 1, unit: '%', register: false, get: () => P.s, set: (x) => { P.s = x; emit(); } });
  P.bV = blade(fields, 'Jasność', { min: 0, max: 100, step: 1, unit: '%', register: false, get: () => P.v, set: (x) => { P.v = x; emit(); } });
  fields.append(hexIn);
  button(foot, 'Gotowe', () => closePicker(true), { cls: 'primary' });

  function drawSv() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = svWrap.clientWidth || 228;
    const h = svWrap.clientHeight || 140;
    if (sv.width !== Math.round(w * dpr)) { sv.width = Math.round(w * dpr); sv.height = Math.round(h * dpr); }
    const ctx = sv.getContext('2d');
    const W = sv.width;
    const H = sv.height;
    ctx.fillStyle = rgbToHex(...hsbToRgb(P.h, 100, 100));
    ctx.fillRect(0, 0, W, H);
    let g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // wheel geometry in CSS px: ring between rIn and rOut, square inscribed in the inner circle
  const WG = { size: 0, rOut: 0, rIn: 0, half: 0 };
  let ringCache = null;
  function drawWheel() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = wheelWrap.clientWidth || 228;
    WG.size = size;
    WG.rOut = size / 2 - 1;
    WG.rIn = WG.rOut * 0.8;
    WG.half = (WG.rIn - 6) / Math.SQRT2;
    const W = Math.round(size * dpr);
    if (wheel.width !== W) { wheel.width = W; wheel.height = W; ringCache = null; }
    const ctx = wheel.getContext('2d');
    const c = W / 2;
    if (!ringCache) {
      ringCache = document.createElement('canvas');
      ringCache.width = W;
      ringCache.height = W;
      const rc = ringCache.getContext('2d');
      const ro = WG.rOut * dpr;
      const ri = WG.rIn * dpr;
      for (let a = 0; a < 360; a++) { // hue 0 (red) at the top, clockwise
        const a0 = ((a - 90.6) * Math.PI) / 180;
        const a1 = ((a - 89.4 + 0.6) * Math.PI) / 180;
        rc.beginPath();
        rc.arc(c, c, ro, a0, a1);
        rc.arc(c, c, ri, a1, a0, true);
        rc.closePath();
        rc.fillStyle = rgbToHex(...hsbToRgb(a, 100, 100));
        rc.fill();
      }
    }
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(ringCache, 0, 0);
    const h = WG.half * dpr;
    const x0 = c - h;
    const sz = 2 * h;
    ctx.fillStyle = rgbToHex(...hsbToRgb(P.h, 100, 100));
    ctx.fillRect(x0, x0, sz, sz);
    let g = ctx.createLinearGradient(x0, 0, x0 + sz, 0);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, x0, sz, sz);
    g = ctx.createLinearGradient(0, x0, 0, x0 + sz);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(x0, x0, sz, sz);
  }
  const wheelMode = () => uiPref('pickerMode') !== 'square';
  P.applyMode = () => {
    const w = wheelMode();
    wheelWrap.hidden = !w;
    svWrap.hidden = w;
    hueWrap.hidden = w;
    for (const [v, b] of modeBtns) b.setAttribute('aria-pressed', String((v === 'wheel') === w));
  };
  P.sync = (redrawSv = true) => {
    if (wheelMode()) {
      if (redrawSv || WG.size !== wheelWrap.clientWidth) drawWheel();
      const c = WG.size / 2;
      const rm = (WG.rIn + WG.rOut) / 2;
      const a = ((P.h - 90) * Math.PI) / 180;
      ringDot.style.left = `${c + Math.cos(a) * rm}px`;
      ringDot.style.top = `${c + Math.sin(a) * rm}px`;
      sqDot.style.left = `${c - WG.half + (P.s / 100) * 2 * WG.half}px`;
      sqDot.style.top = `${c - WG.half + (1 - P.v / 100) * 2 * WG.half}px`;
    } else if (redrawSv) drawSv();
    svDot.style.left = `${P.s}%`;
    svDot.style.top = `${100 - P.v}%`;
    hueDot.style.left = `${(P.h / 360) * 100}%`;
    const hex = P.hex();
    prevNew.style.background = hex;
    if (document.activeElement !== hexIn) hexIn.value = hex;
    P.bH.refresh(); P.bS.refresh(); P.bV.refresh();
  };
  function emit(redrawSv = true, exact = null) {
    P.exact = exact;
    P.sync(redrawSv);
    if (P.cb) P.cb(P.hex());
  }
  P.setHex = (hex) => {
    const [h, s, v] = rgbToHsb(...hexToRgb(hex));
    // keep hue when the colour is grey / black (hue is undefined there)
    if (s > 0 && v > 0) P.h = Math.round(h);
    P.s = Math.round(s);
    P.v = Math.round(v);
  };

  function dragArea(area, onMove) {
    area.addEventListener('pointerdown', (e) => {
      area.setPointerCapture(e.pointerId);
      onMove(e);
      const mv = (ev) => onMove(ev);
      const up = () => { area.removeEventListener('pointermove', mv); area.removeEventListener('pointerup', up); area.removeEventListener('pointercancel', up); };
      area.addEventListener('pointermove', mv);
      area.addEventListener('pointerup', up);
      area.addEventListener('pointercancel', up);
    });
  }
  // wheel: the part touched first (ring or square) stays active for the whole drag
  let wheelPart = null;
  wheelWrap.addEventListener('pointerdown', (e) => {
    const r = wheelWrap.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(dx, dy);
    wheelPart = d >= WG.rIn - 4 ? (d <= WG.rOut + 8 ? 'ring' : null) : 'square';
  }, true);
  dragArea(wheelWrap, (e) => {
    if (!wheelPart) return;
    const r = wheelWrap.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    if (wheelPart === 'ring') {
      P.h = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360);
      emit(true);
    } else {
      P.s = Math.round(clamp((dx + WG.half) / (2 * WG.half), 0, 1) * 100);
      P.v = Math.round(100 - clamp((dy + WG.half) / (2 * WG.half), 0, 1) * 100);
      emit(false);
    }
  });
  dragArea(svWrap, (e) => {
    const r = svWrap.getBoundingClientRect();
    P.s = Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 100);
    P.v = Math.round(100 - clamp((e.clientY - r.top) / r.height, 0, 1) * 100);
    emit(false);
  });
  dragArea(hueWrap, (e) => {
    const r = hueWrap.getBoundingClientRect();
    P.h = Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 360);
    emit(true);
  });
  hexIn.addEventListener('change', () => {
    let v = hexIn.value.trim();
    if (!v.startsWith('#')) v = `#${v}`;
    if (isHex(v)) { P.setHex(v.toLowerCase()); emit(true, v.toLowerCase()); }
    hexIn.value = P.hex();
  });
  prevOld.addEventListener('click', () => { P.setHex(P.orig); emit(true, P.orig); });

  P.renderRecent = () => {
    recent.innerHTML = '';
    const list = loadRecent();
    recentLab.hidden = !list.length;
    for (const hex of list) {
      const s = el('button', 'pk-rc');
      s.type = 'button';
      s.style.background = hex;
      s.title = hex;
      s.setAttribute('aria-label', hex);
      s.addEventListener('click', () => { P.setHex(hex); emit(true, hex); });
      recent.append(s);
    }
  };

  document.addEventListener('pointerdown', (e) => {
    if (pop.hidden) return;
    if (pop.contains(e.target) || (P.anchor && P.anchor.contains(e.target))) return;
    closePicker(true);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (pop.hidden) return;
    if (e.key === 'Escape') { P.setHex(P.orig); emit(true, P.orig); closePicker(false); }
  });
  window.addEventListener('resize', () => { if (!pop.hidden) closePicker(true); });
  return P;
}

function openPicker(anchor, label, get, cb) {
  if (!picker) picker = buildPicker();
  const P = picker;
  if (!P.pop.hidden && P.anchor === anchor) { closePicker(true); return; }
  if (!P.pop.hidden) closePicker(true);
  P.anchor = anchor;
  P.cb = cb;
  P.orig = get();
  P.title.textContent = label;
  P.pop.querySelector('.pk-old').style.background = P.orig;
  P.setHex(P.orig);
  P.exact = P.orig;
  P.renderRecent();
  P.applyMode();
  P.pop.hidden = false;
  anchor.setAttribute('aria-expanded', 'true');
  // place next to the swatch, inside the viewport
  const r = anchor.getBoundingClientRect();
  const pw = P.pop.offsetWidth;
  const ph = P.pop.offsetHeight;
  const m = 8;
  const panelEl = anchor.closest('#panel');
  const side = panelEl && getComputedStyle(document.getElementById('app')).flexDirection !== 'column'
    ? panelEl.getBoundingClientRect().left : r.left;
  let left = side - pw - 10;
  let top = r.top - 60;
  if (left < m) { // no room on the left (narrow / drawer layout): above or below the swatch
    left = clamp(r.left + r.width / 2 - pw / 2, m, window.innerWidth - pw - m);
    top = r.top - ph - 10 >= m ? r.top - ph - 10 : r.bottom + 10;
  }
  P.pop.style.left = `${left}px`;
  P.pop.style.top = `${clamp(top, m, Math.max(m, window.innerHeight - ph - m))}px`;
  P.sync(true);
}

function closePicker(keep) {
  const P = picker;
  if (!P || P.pop.hidden) return;
  // a value typed into the picker (hex / H S B) is committed on blur - do it while cb is still set
  if (keep && P.pop.contains(document.activeElement)) document.activeElement.blur();
  P.pop.hidden = true;
  if (P.anchor) P.anchor.setAttribute('aria-expanded', 'false');
  if (keep && P.hex() !== P.orig) pushRecent(P.hex());
  P.anchor = null;
  P.cb = null;
}

// ---------------------------------------------------------------------------
// Light direction: disc + "Kierunek" / "Wysokość" blades
// Inner circle (r <= 1) = light from the viewer's side (z > 0, camera space).
// Ring (1 < r <= 2) = light from behind the model (z < 0).
// ---------------------------------------------------------------------------

export function discToDir(u, v) {
  let r = Math.hypot(u, v);
  if (r > 2) { u *= 2 / r; v *= 2 / r; r = 2; }
  if (r <= 1) return [u, v, Math.sqrt(Math.max(0, 1 - r * r))];
  const rp = 2 - r;
  const k = r > 1e-6 ? rp / r : 0;
  return [u * k, v * k, -Math.sqrt(Math.max(0, 1 - rp * rp))];
}

export function dirToDisc([x, y, z]) {
  const len = Math.hypot(x, y, z) || 1;
  x /= len; y /= len; z /= len;
  if (z >= 0) return [x, y];
  const rp = Math.hypot(x, y);
  if (rp < 1e-6) return [2, 0];
  const r = 2 - rp;
  return [(x / rp) * r, (y / rp) * r];
}

const D2R = Math.PI / 180;
// azimuth: 0 = from the viewer, -90 = from the left of the screen, +90 = right, 180 = from behind
// elevation: +90 = from above, -90 = from below
export function dirToAzEl([x, y, z]) {
  const l = Math.hypot(x, y, z) || 1;
  return [Math.atan2(x / l, z / l) / D2R, Math.asin(clamp(y / l, -1, 1)) / D2R];
}
export function azElToDir(az, elv) {
  const a = az * D2R;
  const e = elv * D2R;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

export function shadeSphere(ctx, W, lights, { bg = null, base = 34, gain = 206 } = {}) {
  // lights: [[dir, weight], ...]; grey lambert ball filling the canvas
  const img = ctx.createImageData(W, W);
  const px = img.data;
  const c = W / 2;
  const R = W / 2 - 1;
  const L = lights.map(([d, w]) => { const l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l, w]; });
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5 - c) / R;
      const v = -(j + 0.5 - c) / R;
      const r2 = u * u + v * v;
      const o = (j * W + i) * 4;
      if (r2 <= 1) {
        const nz = Math.sqrt(1 - r2);
        let lam = 0;
        for (const [lx, ly, lz, w] of L) lam += Math.max(0, u * lx + v * ly + nz * lz) * w;
        const g = base + gain * Math.min(1, lam);
        const a = Math.min(1, (1 - Math.sqrt(r2)) * R * 1.5); // soft edge
        px[o] = g; px[o + 1] = g; px[o + 2] = g; px[o + 3] = 255 * a;
      } else if (bg) {
        px[o] = bg[0]; px[o + 1] = bg[1]; px[o + 2] = bg[2]; px[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function lightControl(parent, { get, set, getColor, label }) {
  const S = 112;
  const wrap = el('div', 'light-ctl');
  const left = el('div', 'disc-col');
  const c = document.createElement('canvas');
  c.className = 'disc';
  c.style.width = `${S}px`;
  c.style.height = `${S}px`;
  c.tabIndex = 0;
  c.setAttribute('role', 'application');
  c.setAttribute('aria-label', `${label}: kierunek światła. Strzałki zmieniają kierunek i wysokość.`);
  left.append(c);
  const right = el('div', 'disc-fields');
  wrap.append(left, right);
  parent.append(wrap);

  let dpr = 0;
  let W = 0;
  let lastKey = '';
  let lastAz = 0;
  const azEl = () => {
    const [az, e] = dirToAzEl(get());
    if (Math.abs(e) < 89.5) lastAz = az;
    return [Math.abs(e) < 89.5 ? az : lastAz, e];
  };

  function draw() {
    const cur = Math.min(window.devicePixelRatio || 1, 2);
    if (cur !== dpr) { // also after browser zoom
      dpr = cur;
      W = Math.round(S * dpr);
      c.width = W;
      c.height = W;
      lastKey = '';
    }
    const d = get();
    const col = getColor();
    const key = `${d.join(',')}|${col}`;
    if (key === lastKey) return;
    lastKey = key;
    const ctx = c.getContext('2d');
    const cx = W / 2;
    const Rt = W / 2 - 2 * dpr;
    const Ri = Rt / 2;
    ctx.clearRect(0, 0, W, W);
    // ring = behind
    ctx.beginPath();
    ctx.arc(cx, cx, Rt, 0, Math.PI * 2);
    ctx.fillStyle = '#303036';
    ctx.fill();
    // inner ball (offscreen so the ring is kept)
    const ball = document.createElement('canvas');
    const bw = Math.round(Ri * 2);
    ball.width = bw;
    ball.height = bw;
    shadeSphere(ball.getContext('2d'), bw, [[d, 1]]);
    ctx.drawImage(ball, cx - bw / 2, cx - bw / 2);
    ctx.strokeStyle = '#5a5a62';
    ctx.lineWidth = dpr;
    ctx.beginPath(); ctx.arc(cx, cx, Ri, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cx, Rt - dpr / 2, 0, Math.PI * 2); ctx.stroke();
    const [du, dv] = dirToDisc(d);
    const x = cx + du * Ri;
    const y = cx - dv * Ri;
    ctx.beginPath();
    ctx.arc(x, y, 7 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = d[2] < 0 ? '#ffae70' : '#ffffff';
    ctx.stroke();
  }

  const bAz = blade(right, 'Kierunek', {
    min: -180, max: 180, step: 1, unit: '°',
    title: '0° = od patrzącego, -90° = z lewej, 90° = z prawej, 180° = z tyłu. Przeciągnij albo kliknij i wpisz.',
    get: () => Math.round(azEl()[0]),
    set: (v) => { lastAz = v; set(azElToDir(v, azEl()[1])); draw(); bEl.refresh(); },
  });
  const bEl = blade(right, 'Wysokość', {
    min: -90, max: 90, step: 1, unit: '°',
    title: '90° = z góry, 0° = na wysokości oczu, -90° = od dołu.',
    get: () => Math.round(azEl()[1]),
    set: (v) => { set(azElToDir(azEl()[0], v)); draw(); bAz.refresh(); },
  });
  right.append(el('div', 'hint-s', 'Tarcza: środek = z przodu, pierścień = z tyłu.'));

  let dragging = false;
  function fromEvent(e) {
    const rect = c.getBoundingClientRect();
    const k = W / rect.width;
    const cx = W / 2;
    const Ri = (W / 2 - 2 * dpr) / 2;
    const x = (e.clientX - rect.left) * k;
    const y = (e.clientY - rect.top) * k;
    set(discToDir((x - cx) / Ri, -(y - cx) / Ri));
    draw();
    bAz.refresh();
    bEl.refresh();
  }
  c.addEventListener('pointerdown', (e) => { dragging = true; c.setPointerCapture(e.pointerId); fromEvent(e); });
  c.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
  c.addEventListener('pointerup', () => { dragging = false; });
  c.addEventListener('pointercancel', () => { dragging = false; });
  c.addEventListener('keydown', (e) => {
    const st = e.shiftKey ? 1 : 5;
    let [az, ev] = azEl();
    if (e.key === 'ArrowLeft') az -= st;
    else if (e.key === 'ArrowRight') az += st;
    else if (e.key === 'ArrowUp') ev = Math.min(90, ev + st);
    else if (e.key === 'ArrowDown') ev = Math.max(-90, ev - st);
    else return;
    e.preventDefault();
    if (az > 180) az -= 360;
    if (az < -180) az += 360;
    lastAz = az; // azimuth is undefined straight above / below: remember it
    set(azElToDir(az, ev));
    draw();
    bAz.refresh();
    bEl.refresh();
  });
  window.addEventListener('resize', draw);

  const redraw = () => { draw(); bAz.refresh(); bEl.refresh(); };
  draw();
  refreshers.push(redraw);
  return { redraw };
}
