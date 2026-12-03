// Visual setup controls. Each native <select data-widget="..."> stays in the DOM (hidden) as the source of truth;
// the widgets render from its options and write back through value + a bubbling 'change' event.
const THEME_ICON = { street: '🏙', plaza: '⛲', warehouse: '🏭', park: '🌳', harbor: '⚓', gym: '🏀', chase: '🏁' };
const hex = (n) => `#${(n ?? 0).toString(16).padStart(6, '0')}`;

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function button(cls, label) {
  const b = el('button', cls);
  b.type = 'button';
  b.dataset.ui = 'none'; // the select's change event already plays the toggle sound
  if (label) b.setAttribute('aria-label', label);
  return b;
}

function commit(select, index) {
  if (index < 0 || index >= select.options.length || index === select.selectedIndex || select.options[index].disabled) return;
  select.selectedIndex = index;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

// Programmatic `select.value = x` (main.js, the title hub) must also refresh the widget.
function watch(select, refresh) {
  const proto = Object.getPrototypeOf(select);
  for (const prop of ['value', 'selectedIndex']) {
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop) ?? Object.getOwnPropertyDescriptor(proto, prop);
    Object.defineProperty(select, prop, {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, v); refresh(); },
    });
  }
  select.addEventListener('change', refresh);
  new MutationObserver(refresh).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
}

function build(select, host, items, cls, fill) {
  host.replaceChildren();
  items.forEach((opt, i) => {
    const b = button(cls, opt.text);
    b.setAttribute('role', 'radio');
    b.dataset.index = i;
    b.dataset.value = opt.value;
    b.disabled = opt.disabled;
    fill(b, opt, i);
    b.addEventListener('click', () => commit(select, i));
    host.append(b);
  });
}

function sync(select, host) {
  const current = select.selectedIndex;
  for (const b of host.querySelectorAll('[role="radio"]')) {
    const on = +b.dataset.index === current;
    b.setAttribute('aria-checked', String(on));
    b.classList.toggle('on', on);
    b.tabIndex = 0;
  }
}

function segmented(select) {
  const host = el('div', 'seg');
  host.setAttribute('role', 'radiogroup');
  host.setAttribute('aria-label', select.getAttribute('aria-label') ?? '');
  const render = () => {
    const opts = [...select.options];
    // Rebuild only when the option list changes, otherwise just sync selection.
    const sig = opts.map((o) => `${o.value}|${o.text}|${o.disabled}`).join(';');
    if (host.dataset.sig !== sig) {
      host.dataset.sig = sig;
      host.style.setProperty('--n', opts.length);
      host.classList.toggle('many', opts.length > 3);
      build(select, host, opts, 'seg-btn', (b, o) => {
        if (o.dataset.icon) b.append(el('i', 'seg-ico', o.dataset.icon));
        b.append(el('span', 'seg-txt', o.dataset.label ?? o.text));
        if (o.dataset.sub) b.append(el('small', 'seg-sub', o.dataset.sub));
      });
    }
    sync(select, host);
  };
  select.after(host);
  watch(select, render);
  render();
  return host;
}

function modeCards(select) {
  const host = el('div', 'mode-cards');
  host.setAttribute('role', 'radiogroup');
  host.setAttribute('aria-label', 'Game mode');
  const render = () => {
    const opts = [...select.options];
    const sig = opts.map((o) => o.value).join(';');
    if (host.dataset.sig !== sig) {
      host.dataset.sig = sig;
      build(select, host, opts, 'mcard', (b, o) => {
        b.dataset.mode = o.value;
        b.append(el('i', 'mcard-ico', o.dataset.icon ?? ''), el('b', 'mcard-name', o.text), el('small', 'mcard-desc', o.dataset.desc ?? ''));
      });
    }
    sync(select, host);
  };
  select.after(host);
  watch(select, render);
  render();
  return host;
}

function stepper(select) {
  const host = el('div', 'stepper');
  const minus = button('step-btn', `Fewer ${select.getAttribute('aria-label') ?? ''}`);
  const plus = button('step-btn', `More ${select.getAttribute('aria-label') ?? ''}`);
  minus.textContent = '−'; plus.textContent = '+';
  const num = el('output', 'step-num');
  const icon = el('i', 'step-ico', select.dataset.icon ?? '');
  const mid = el('div', 'step-mid');
  mid.append(num, icon);
  host.append(minus, mid, plus);
  const render = () => {
    num.textContent = select.options[select.selectedIndex]?.text ?? '';
    minus.disabled = select.selectedIndex <= 0;
    plus.disabled = select.selectedIndex >= select.options.length - 1;
  };
  minus.addEventListener('click', () => commit(select, select.selectedIndex - 1));
  plus.addEventListener('click', () => commit(select, select.selectedIndex + 1));
  // Gamepad left/right on a stepper button nudges the value.
  host.addEventListener('menustep', (e) => commit(select, select.selectedIndex + e.detail.direction));
  select.after(host);
  watch(select, render);
  render();
  return host;
}

function mapCarousel(select, maps) {
  const host = el('div', 'carousel');
  host.setAttribute('role', 'radiogroup');
  host.setAttribute('aria-label', 'Arena');
  const render = () => {
    const opts = [...select.options];
    const sig = opts.map((o) => o.text).join(';');
    if (host.dataset.sig !== sig) {
      host.dataset.sig = sig;
      build(select, host, opts, 'map-card', (b, o, i) => {
        const m = maps?.[i] ?? {};
        const sw = el('span', 'map-swatch');
        sw.style.setProperty('--floor', hex(m.floor));
        sw.style.setProperty('--trim', hex(m.trim));
        sw.style.setProperty('--line', hex(m.line));
        sw.append(el('i', 'map-ico', THEME_ICON[m.theme] ?? '🗺'));
        b.append(sw, el('b', 'map-name', o.text));
      });
    }
    sync(select, host);
    const on = host.querySelector('.on');
    if (on && host.clientWidth) host.scrollLeft = on.offsetLeft - (host.clientWidth - on.offsetWidth) / 2;
  };
  select.after(host);
  watch(select, render);
  render();
  return host;
}

// Gamepad / keyboard: left-right on a radio-style button moves the selection to its neighbour.
function stepRadios(root) {
  root.addEventListener('menustep', (e) => {
    const b = e.target.closest?.('[role="radio"]');
    const group = b?.parentElement;
    if (!group) return;
    const sel = group.parentElement.querySelector('select');
    const dir = e.detail.direction;
    let i = +b.dataset.index + dir;
    while (sel.options[i]?.disabled) i += dir;
    if (i < 0 || i >= sel.options.length) return;
    commit(sel, i);
    group.querySelector(`[data-index="${i}"]`)?.focus();
  });
  root.addEventListener('keydown', (e) => {
    const b = e.target.closest?.('[role="radio"]');
    if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    b.dispatchEvent(new CustomEvent('menustep', { bubbles: true, detail: { direction: e.key === 'ArrowRight' ? 1 : -1 } }));
  });
}

function summary(root, maps) {
  const box = root.querySelector('#setup-summary');
  if (!box) return () => {};
  const v = (id) => root.querySelector(`#${id}`);
  const text = (id) => v(id)?.selectedOptions?.[0]?.text ?? '';
  const label = (id) => v(id)?.selectedOptions?.[0]?.dataset.label ?? text(id);
  return () => {
    const mode = v('opt-mode').value;
    const chips = [[v('opt-mode').selectedOptions[0]?.dataset.icon, text('opt-mode')]];
    if (mode !== 'maze') chips.push([THEME_ICON[maps?.[+v('opt-map').value]?.theme] ?? '🗺', text('opt-map')]);
    if (mode === 'maze') chips.push(['▦', `${label('opt-maze-size')} maze`]);
    else chips.push(['👥', `${text('opt-runners')} vs ${mode === 'freeze' ? text('opt-seekers') : mode === 'tag' ? '1 IT' : 'virus'}`]);
    if (mode === 'freeze') chips.push(['⏱', label('opt-duration')]);
    if (+v('opt-players').value > 1) chips.push(['🎮', `${v('opt-players').value}P`]);
    const shown = chips.filter(([, t]) => t);
    const sig = JSON.stringify(shown);
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.replaceChildren(...shown.map(([i, t]) => {
      const c = el('span', 'chip');
      c.append(el('i', null, i ?? ''), document.createTextNode(t));
      return c;
    }));
  };
}

export function initSetupUI({ maps } = {}) {
  const root = document;
  for (const select of root.querySelectorAll('select[data-widget]')) {
    const kind = select.dataset.widget;
    select.classList.add('native-hidden');
    select.tabIndex = -1;
    if (kind === 'seg') segmented(select);
    else if (kind === 'cards') modeCards(select);
    else if (kind === 'stepper') stepper(select);
    else if (kind === 'map') mapCarousel(select, maps);
  }
  stepRadios(root);
  const update = summary(root, maps);
  const menu = root.getElementById('menu');
  menu?.addEventListener('change', update);
  new MutationObserver(update).observe(menu, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  update();
  return update;
}
