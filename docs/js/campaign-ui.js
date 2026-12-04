// Campaign screen: scrollable world map, level sheet, results panel and pause goals.
import { WORLDS, LEVEL_COUNT, MODE_INFO, MAP_NAMES, levelById, worldLevels } from './campaign-levels.js?v=camp1';
import {
  loadProgress, saveProgress, recordResult, isUnlocked, isCleared, marksOf, starsOf, totalStars, maxStars, nextLevelId,
} from './campaign.js?v=camp1';

const $ = (id) => document.getElementById(id);
const ROW = 104, TOP = 6;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const haptic = (ms) => { try { navigator.vibrate?.(ms); } catch { /* unsupported or blocked */ } };
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const starRow = (count, className = 'mini-stars') => {
  const row = el('span', className);
  row.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) row.append(el('i', i < count ? 'on' : '', '★'));
  return row;
};
const bossTitle = (level) => level.name.replace(/^BOSS: /, '');

function renderGoals(list, level, marks, details = null) {
  list.replaceChildren();
  level.stars.forEach((goal, i) => {
    const li = el('li', marks[i] ? 'ok' : '');
    li.append(el('span', 'gs', '★'), el('span', 'gt', goal.text));
    if (details?.[i]) li.append(el('span', 'gd', details[i]));
    const tick = el('b', 'gk', marks[i] ? '✓' : '○');
    tick.setAttribute('aria-label', marks[i] ? 'done' : 'not done');
    li.append(tick);
    list.append(li);
  });
}

export function initCampaignUI({ play, sfx = null }) {
  let progress = loadProgress();
  let sheetLevel = null, popTimers = [];
  const root = $('campaign'), scroll = $('camp-scroll'), sheet = $('camp-sheet');

  const showToast = (message) => {
    const toast = $('camp-toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 1800);
  };

  function renderMap() {
    const current = nextLevelId(progress);
    scroll.replaceChildren();
    for (const world of WORLDS) {
      const levels = worldLevels(world.id);
      const section = el('section', 'camp-world');
      section.style.setProperty('--wc', world.color);
      const worldStars = levels.reduce((sum, level) => sum + starsOf(progress, level.id), 0);
      const locked = !isUnlocked(progress, levels[0].id);
      section.classList.toggle('locked', locked);
      const banner = el('header', 'camp-banner');
      const title = el('div', 'camp-banner-title');
      title.append(el('span', 'camp-emoji', world.emoji), el('h2', '', `World ${world.id}: ${world.name}`));
      banner.append(title, el('span', 'camp-world-stars', `★ ${worldStars}/${levels.length * 3}`), el('p', '', locked ? 'Clear the previous world to unlock.' : world.blurb));
      const path = el('div', 'camp-path');
      path.style.height = `${levels.length * ROW + TOP * 2}px`;
      const points = levels.map((level) => ({ x: 50 + 27 * Math.sin(level.slot * 0.95 + world.id * 0.7), y: TOP + level.slot * ROW + 32 }));
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', `0 0 100 ${levels.length * ROW + TOP * 2}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      const shape = points.map((p, i) => {
        if (!i) return `M ${p.x} ${p.y}`;
        const q = points[i - 1], mid = (q.y + p.y) / 2;
        return `C ${q.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
      }).join(' ');
      for (const className of ['camp-road-bed', 'camp-road']) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', shape);
        line.setAttribute('class', className);
        svg.append(line);
      }
      path.append(svg);
      levels.forEach((level, i) => {
        const open = isUnlocked(progress, level.id), done = isCleared(progress, level.id);
        const node = el('button', 'camp-node');
        node.type = 'button';
        node.dataset.level = level.id;
        node.style.left = `${points[i].x}%`;
        node.style.top = `${TOP + level.slot * ROW}px`;
        node.classList.toggle('locked', !open);
        node.classList.toggle('done', done);
        node.classList.toggle('boss', level.boss);
        node.classList.toggle('current', level.id === current);
        if (!open) node.dataset.ui = 'back';
        const stars = starsOf(progress, level.id);
        node.setAttribute('aria-label', `Level ${level.id}, ${bossTitle(level)}${level.boss ? ', boss' : ''}. ${open ? `${stars} of 3 stars` : 'Locked'}`);
        if (level.id === current) node.setAttribute('aria-current', 'step');
        const disc = el('span', 'camp-disc', open ? String(level.id) : '🔒');
        if (level.boss && open) disc.append(el('small', '', '👑'));
        node.append(disc);
        if (open) node.append(starRow(stars));
        node.addEventListener('click', () => (open ? openSheet(level.id) : showToast(`Clear level ${level.id - 1} to unlock this one.`)));
        path.append(node);
      });
      section.append(banner, path);
      scroll.append(section);
    }
    $('camp-total').textContent = `★ ${totalStars(progress)} / ${maxStars()}`;
    const next = nextLevelId(progress);
    $('camp-continue').textContent = next ? `Continue · Level ${next}` : 'All levels cleared!';
  }

  function focusNode(id, smooth = false) {
    const node = scroll.querySelector(`[data-level="${id}"]`);
    node?.scrollIntoView({ block: 'center', behavior: smooth && !reducedMotion.matches ? 'smooth' : 'auto' });
    return node;
  }

  function open(focusId = null, { sheet: showSheet = false } = {}) {
    progress = loadProgress();
    renderMap();
    $('home').hidden = true;
    $('menu').hidden = true;
    root.hidden = false;
    const id = focusId ?? nextLevelId(progress) ?? LEVEL_COUNT;
    focusNode(id)?.focus({ preventScroll: true });
    if (showSheet) openSheet(id);
  }

  function close() {
    closeSheet(false);
    root.hidden = true;
    $('home').hidden = false;
    window.__titleHub?.refresh?.();
    $('mode-play').focus();
  }

  function openSheet(id) {
    const level = levelById(id);
    if (!level || !isUnlocked(progress, id)) return;
    sheetLevel = level;
    const mode = MODE_INFO[level.mode];
    $('sheet-eyebrow').textContent = `WORLD ${level.world} · LEVEL ${level.id}${level.boss ? ' · BOSS' : ''}`;
    $('sheet-title').textContent = bossTitle(level);
    $('sheet-chips').replaceChildren(
      el('span', 'chip', `${mode.icon} ${mode.label}`),
      el('span', 'chip', level.mode === 'maze' ? `🌿 ${level.mazeSize === 5 ? 'Compact' : 'Standard'} maze` : `📍 ${MAP_NAMES[level.map]}`),
      el('span', 'chip', level.role === 'seeker' ? '👹 You are the seeker' : '🏃 You are a runner'),
      ...(level.mode === 'maze' ? [] : [el('span', 'chip', `🤖 CPU: ${level.cpuSkill}`), el('span', 'chip', level.rounds > 1 ? `⏱ ${level.rounds} × ${level.time}s` : `⏱ ${level.time}s`)]),
    );
    renderGoals($('sheet-goals'), level, marksOf(progress, id));
    $('sheet-hint').textContent = level.hint;
    $('sheet-best').replaceChildren(el('span', '', 'Best'), starRow(starsOf(progress, id), 'mini-stars big'));
    scroll.inert = true;
    sheet.hidden = false;
    $('sheet-play').focus({ preventScroll: true });
    sheet.querySelector('.camp-card').scrollTop = 0;
  }

  function closeSheet(refocus = true) {
    if (sheet.hidden) return false;
    const id = sheetLevel?.id;
    sheet.hidden = true;
    scroll.inert = false;
    sheetLevel = null;
    if (refocus && id) scroll.querySelector(`[data-level="${id}"]`)?.focus({ preventScroll: true });
    return true;
  }

  $('camp-back').addEventListener('click', close);
  $('sheet-close').addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', (event) => { if (event.target === sheet) closeSheet(); });
  $('sheet-play').addEventListener('click', () => { if (sheetLevel) { haptic(14); play(sheetLevel); } });
  $('camp-continue').addEventListener('click', () => {
    const next = nextLevelId(progress) ?? LEVEL_COUNT;
    focusNode(next, true);
    openSheet(next);
  });
  $('title-campaign').addEventListener('click', () => open());
  $('mode-continue').addEventListener('click', () => open(null, { sheet: true }));
  document.addEventListener('keydown', (event) => {
    if (root.hidden || event.key !== 'Escape') return;
    event.preventDefault();
    if (!closeSheet()) close();
  });

  // ---- results panel (inside the existing #result dialog) ---------------------------------
  function resetResult() {
    popTimers.forEach(clearTimeout);
    popTimers = [];
    $('camp-result').hidden = true;
    $('camp-next').hidden = true;
    $('camp-select').hidden = true;
    $('replay').textContent = 'Play again →';
  }

  // info: { level, res: evaluateLevel result, rec: recordResult summary }
  function renderResult({ level, res, rec }) {
    resetResult();
    $('camp-result').hidden = false;
    $('camp-result-stars').replaceChildren(...[0, 1, 2].map((i) => el('i', `rs${res.stars[i] ? ' earned' : ''}`, '★')));
    renderGoals($('camp-result-goals'), level, res.stars, res.reasons.map((r) => r.detail));
    const notes = [];
    if (rec.firstClear && rec.unlockedNext) notes.push(`Level ${rec.unlockedNext} unlocked!`);
    else if (rec.firstClear) notes.push('Campaign complete!');
    if (rec.newStars > 0 && !rec.firstClear) notes.push(`+${rec.newStars} new star${rec.newStars === 1 ? '' : 's'}`);
    notes.push(`Best: ${'★'.repeat(rec.best)}${'☆'.repeat(3 - rec.best)}`, `Total ★ ${totalStars(progress)}/${maxStars()}`);
    $('camp-result-best').textContent = notes.join(' · ');
    $('camp-select').hidden = false;
    $('camp-next').hidden = !(res.cleared && level.id < LEVEL_COUNT);
    $('replay').textContent = res.cleared ? 'Replay for stars' : 'Retry →';
    $('next-round').hidden = true;
    $('replay').hidden = false;
  }

  // Called when the dialog becomes visible: pops each earned star with a rising ping.
  function popStars(info) {
    popTimers.forEach(clearTimeout);
    popTimers = [];
    const stars = [...$('camp-result-stars').children];
    let n = 0;
    info.res.stars.forEach((earned, i) => {
      if (!earned) return;
      const order = n++;
      popTimers.push(setTimeout(() => {
        stars[i]?.classList.add('pop');
        sfx?.ui('star', order * 3);
        haptic(order === 2 ? 30 : 12);
      }, 300 + order * 450));
    });
  }

  function showPauseGoals(level) {
    $('pause-goals').hidden = !level;
    if (!level) return;
    $('pause-goals-title').textContent = `Level ${level.id} · ${level.boss ? 'Boss: ' : ''}${bossTitle(level)}`;
    renderGoals($('pause-goals-list'), level, marksOf(progress, level.id));
  }

  // Saves a finished match and returns the summary used by renderResult.
  function record(level, res) {
    progress = loadProgress();
    const rec = recordResult(progress, level.id, res.stars);
    saveProgress(progress);
    return { level, res, rec };
  }

  return {
    open, close, closeSheet, resetResult, renderResult, popStars, showPauseGoals, record,
    get isOpen() { return !root.hidden; },
    get sheetOpen() { return !sheet.hidden; },
    back() { if (!closeSheet()) close(); },
  };
}
