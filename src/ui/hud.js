// DOM overlay helpers.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const css = (hex) => `#${(hex >>> 0).toString(16).padStart(6, '0')}`;

export const STATIONS = [
  ['ingots', 'Ingots'], ['furnace', 'Furnace'], ['anvil', 'Anvil'], ['quench', 'Quench'],
  ['assembly', 'Assembly'], ['altar', 'Altar'], ['rack', 'Rack'], ['arena', 'Arena'],
];

export class Hud {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('hud');
    this.root.innerHTML = '';
    this.heading = h('div', { id: 'heading' }, h('h1'), h('p'));
    this.topbar = h('div', { id: 'topbar' });
    this.stations = h('div', { id: 'stations', class: 'plate' });
    this.panelEl = h('div', { id: 'panel', class: 'plate hidden' });
    this.gaugeEl = h('div', { id: 'gauge', class: 'plate hidden' });
    this.bladeEl = h('div', { id: 'bladeinfo', class: 'plate hidden' });
    this.comboEl = h('div', { id: 'combo', class: 'hidden' }, h('span'), h('small', {}, 'rhythm combo'));
    this.popups = h('div', { id: 'popups' });
    this.toastEl = h('div', { id: 'toast', class: 'plate' });
    this.bannerEl = h('div', { id: 'banner' }, h('h2'), h('p'));
    this.promptEl = h('div', { id: 'prompt', class: 'plate hidden' });
    this.cross = h('div', { id: 'crosshair', class: 'hidden' });
    this.root.append(this.popups, this.heading, this.topbar, this.stations, this.panelEl, this.gaugeEl, this.bladeEl, this.comboEl, this.toastEl, this.bannerEl, this.promptEl, this.cross);

    this.stationButtons = {};
    STATIONS.forEach(([id, name], i) => {
      const b = h('button', { 'data-station': id, onclick: () => { game.sound.ui(); game.go(id); b.blur(); } }, h('b', {}, String(i + 1)), name);
      this.stationButtons[id] = b;
      this.stations.append(b);
    });
    this.walkBtn = h('button', { 'data-station': 'roam', onclick: () => { game.sound.ui(); game.go('roam'); this.walkBtn.blur(); } }, h('b', {}, 'F'), 'Walk');
    this.stationButtons.roam = this.walkBtn;
    this.stations.append(this.walkBtn);

    this.renown = h('span', { class: 'chip' });
    this.soundBtn = h('button', { class: 'chip', onclick: () => { game.toggleSound(); this.soundBtn.blur(); } }, 'Sound on');
    this.topbar.append(
      this.renown,
      h('button', { class: 'chip', onclick: (e) => { game.showCodex(); e.currentTarget.blur(); } }, 'Codex'),
      h('button', { class: 'chip', onclick: (e) => { game.showHelp(); e.currentTarget.blur(); } }, 'Help'),
      this.soundBtn,
    );
    this.cache = {};
  }

  show(v) { this.root.classList.toggle('hidden', !v); }

  title(name, text) {
    if (this.cache.title !== name + text) {
      this.cache.title = name + text;
      this.heading.children[0].textContent = name;
      this.heading.children[1].textContent = text;
    }
  }

  setStation(id) { for (const [k, b] of Object.entries(this.stationButtons)) b.classList.toggle('on', k === id); }
  next(id) {
    if (this.cache.next === id) return;
    this.cache.next = id;
    for (const [k, b] of Object.entries(this.stationButtons)) b.classList.toggle('next', k === id);
  }

  panel(...nodes) {
    const list = nodes.flat().filter(Boolean);
    this.panelEl.classList.toggle('hidden', !list.length);
    const old = this.panelEl.querySelector('.inner');
    const top = old ? old.scrollTop : 0;
    this.panelEl.innerHTML = '';
    if (list.length) {
      const inner = h('div', { class: 'inner' }, list);
      this.panelEl.append(inner);
      inner.scrollTop = top;
    }
    this.game.updateViewOffset();
  }
  get panelWidth() { return this.panelEl.classList.contains('hidden') || this.root.classList.contains('hidden') ? 0 : this.panelEl.offsetWidth; }

  gauge(o) {
    const g = this.gaugeEl;
    g.classList.toggle('hidden', !o);
    if (!o) return;
    if (!g.firstChild) {
      g.append(h('div', { class: 'num' }), h('div', { class: 'tube' }, h('div', { class: 'band' }), h('div', { class: 'fill' }), h('div', { class: 'melt' }), h('div', { class: 'fire' })), h('div', { class: 'lbl' }));
    }
    const max = Math.max(2400, o.melt + 100);
    const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
    const [num, tube, lbl] = g.children;
    const [band, fill, melt, fire] = tube.children;
    num.textContent = `${Math.round(o.temp)}°`;
    band.style.bottom = pct(o.lo);
    band.style.height = pct(o.hi - o.lo);
    melt.style.bottom = pct(o.melt);
    fill.style.height = pct(o.temp);
    fill.style.background = o.color;
    fill.style.boxShadow = `0 0 12px ${o.color}`;
    fire.style.display = o.fire ? '' : 'none';
    if (o.fire) fire.style.bottom = pct(o.fire);
    const state = o.temp > o.melt - 20 ? ['Burning!', '#ff6a72'] : o.temp > o.hi ? ['Very hot', '#ffb04a'] : o.temp >= o.lo ? ['Forging heat', '#8ff0a0'] : o.temp > o.lo - 200 ? ['Cooling', '#ffd35c'] : ['Too cold', '#9fd8ff'];
    lbl.textContent = o.label || state[0];
    lbl.style.color = o.labelColor || state[1];
  }

  bladeInfo(html) {
    this.bladeEl.classList.toggle('hidden', !html);
    if (html && this.cache.blade !== html) { this.cache.blade = html; this.bladeEl.innerHTML = html; }
  }

  combo(n) {
    this.comboEl.classList.toggle('hidden', n < 2);
    if (n >= 2) {
      this.comboEl.firstChild.textContent = `×${n}`;
      this.comboEl.classList.remove('bump');
      void this.comboEl.offsetWidth;
      this.comboEl.classList.add('bump');
    }
  }

  popup(text, x, y, cls = '', color = '') {
    const el = h('div', { class: `pop ${cls}`, style: `left:${x}px;top:${y}px;${color ? `color:${color}` : ''}` }, text);
    (this.game.state === 'arena' ? document.getElementById('arenaPops') || this.popups : this.popups).append(el);
    setTimeout(() => el.remove(), 880);
  }

  toast(text, ms = 3200) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  banner(title, sub, color = '#ffd76a') {
    const b = this.bannerEl;
    b.children[0].textContent = title;
    b.children[0].style.color = color;
    b.children[1].textContent = sub || '';
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  }

  prompt(text) {
    this.promptEl.classList.toggle('hidden', !text);
    if (text) this.promptEl.textContent = text;
  }

  modal(title, body, actions) {
    this.closeModal();
    const close = () => this.closeModal();
    const wrap = h('div', { id: 'modalwrap', onpointerdown: (e) => { if (e.target === wrap) close(); } },
      h('div', { class: 'modal plate', role: 'dialog', 'aria-label': title },
        h('div', { class: 'inner' }, h('h2', {}, title), body,
          h('div', { class: 'row' }, (actions || [{ label: 'Close' }]).map((a) => h('button', { class: `btn ${a.primary ? 'primary' : ''}`, onclick: () => { this.game.sound.ui(); close(); a.onClick?.(); } }, a.label))))));
    document.body.append(wrap);
    this.modalEl = wrap;
    return close;
  }
  closeModal() { this.modalEl?.remove(); this.modalEl = null; }
  get modalOpen() { return !!this.modalEl; }
}
