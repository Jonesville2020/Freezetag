import * as THREE from 'three';
import { Avatar, loadAvatar } from './avatar.js?v=avatar8';
import { createTitleScene } from './title-scene.js?v=camp1';
import { MODES, modeById, cycleIndex, swipeDirection } from './title-modes.js?v=camp1';
import { loadProgress, nextLevelId, totalStars, maxStars, levelById } from './campaign.js?v=camp1';

const $ = (id) => document.getElementById(id);
const home = $('home');
const dock = $('title-dock');
const chips = [...document.querySelectorAll('.mode-chip')];
const card = $('mode-card');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const scene = createTitleScene($('title-stage'), {
  three: THREE,
  avatarFactory: async (appearance, seeker) => new Avatar({ appearance, seeker }, await loadAvatar()),
});
window.__titleScene = scene;

// The 3D backdrop only renders while the home screen is actually visible.
const sync = () => { if (!home.hidden && !document.hidden) scene.start(); else scene.stop(); };
new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ['hidden'] });
document.addEventListener('visibilitychange', sync);
sync();

$('title-studio').addEventListener('click', () => {
  $('custom-play').click();
  const studio = document.querySelector('.studio');
  studio.open = true;
  studio.querySelector('summary').focus();
});

const PLAY_LABEL = { campaign: 'Level map', characters: 'Customize', options: 'Open options', credits: 'Read credits' };
const PANEL_ACTION = { campaign: 'title-campaign', characters: 'title-studio', options: 'home-settings', credits: 'title-credits' };
let current = MODES[0].id;

function haptic(ms) {
  try { navigator.vibrate?.(ms); } catch { /* unsupported or blocked */ }
}

function campaignBlurb() {
  const progress = loadProgress(), next = nextLevelId(progress);
  const stars = `★ ${totalStars(progress)}/${maxStars()}`;
  return next ? `Next: level ${next}, ${levelById(next).name.replace(/^BOSS: /, 'Boss: ')} · ${stars}` : `Every level cleared! · ${stars}`;
}

function select(id, { user = false, direction = 1 } = {}) {
  const mode = modeById(id);
  if (user && mode.id === current) return;
  current = mode.id;
  chips.forEach((chip) => {
    const on = chip.dataset.mode === mode.id;
    chip.setAttribute('aria-selected', String(on));
    chip.classList.toggle('active', on);
    if (on) chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  });
  card.dataset.mode = mode.id;
  $('mode-card-title').textContent = mode.title;
  $('mode-card-blurb').textContent = mode.id === 'campaign' ? campaignBlurb() : mode.blurb;
  $('mode-continue').hidden = mode.id !== 'campaign';
  $('mode-play').textContent = PLAY_LABEL[mode.id] ?? 'Play';
  const game = mode.kind === 'game';
  $('mode-setup').hidden = !game;
  $('mode-quick').hidden = !game;
  card.classList.remove('slide-in');
  void card.offsetWidth;
  card.classList.add('slide-in');
  scene.setMode(mode.id);
  if (user) {
    haptic(8);
    window.__sfx?.ui('whoosh', direction * 2);
  }
}

const step = (direction, followFocus) => {
  const next = MODES[cycleIndex(MODES.findIndex((m) => m.id === current), direction, MODES.length)];
  select(next.id, { user: true, direction });
  if (followFocus) chips.find((chip) => chip.dataset.mode === next.id)?.focus({ preventScroll: true });
};

chips.forEach((chip) => chip.addEventListener('click', () => {
  const to = MODES.findIndex((m) => m.id === chip.dataset.mode), from = MODES.findIndex((m) => m.id === current);
  select(chip.dataset.mode, { user: true, direction: to >= from ? 1 : -1 });
}));

function startMode() {
  const mode = modeById(current);
  haptic(14);
  if (mode.kind === 'panel') { $(PANEL_ACTION[mode.id]).click(); return; }
  $('opt-mode').value = mode.id;
  $('opt-mode').dispatchEvent(new Event('change'));
  $('start').click();
}
$('mode-play').addEventListener('click', startMode);
$('mode-setup').addEventListener('click', () => {
  $('opt-mode').value = current;
  $('opt-mode').dispatchEvent(new Event('change'));
  $('custom-play').click();
});
$('mode-quick').addEventListener('click', () => $('quick-play').click());

// Gamepad left/right on a focused tab or button (see menu-controller) steps through the modes.
home.addEventListener('menustep', (event) => {
  if (event.target.closest?.('#credits-panel')) return;
  step(event.detail.direction, event.target.classList.contains('mode-chip'));
});

// Swipe on the 3D area cycles modes.
let swipe = null;
home.addEventListener('pointerdown', (event) => {
  swipe = event.isPrimary && !event.target.closest('.title-dock, .credits-panel') ? { x: event.clientX, y: event.clientY, t: performance.now() } : null;
});
home.addEventListener('pointerup', (event) => {
  if (!swipe) return;
  const dir = swipeDirection({ dx: event.clientX - swipe.x, dy: event.clientY - swipe.y, dt: performance.now() - swipe.t });
  swipe = null;
  if (dir) step(dir, false);
});
home.addEventListener('pointercancel', () => { swipe = null; });

// Parallax from the mouse, or device tilt on touch devices.
let lastMouse = -Infinity;
home.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  lastMouse = performance.now();
  scene.setParallax((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
});
window.addEventListener('deviceorientation', (event) => {
  if (event.gamma == null || home.hidden || performance.now() - lastMouse < 3000) return;
  scene.setParallax(event.gamma / 25, ((event.beta ?? 45) - 45) / 25);
});

let creditsPad = 0;
function setCredits(open) {
  $('credits-panel').hidden = !open;
  dock.hidden = open;
  home.classList.toggle('credits-open', open);
  clearInterval(creditsPad);
  if (open) {
    $('credits-back').focus();
    let held = false;
    creditsPad = setInterval(() => {
      const pressed = [...(navigator.getGamepads?.() ?? [])].some((p) => p?.connected && (p.buttons[1]?.pressed || p.buttons[9]?.pressed));
      if (pressed && !held) setCredits(false);
      held = pressed;
    }, 80);
  } else $('mode-play').focus();
}
$('title-credits').addEventListener('click', () => setCredits(true));
$('credits-back').addEventListener('click', () => setCredits(false));

document.addEventListener('keydown', (event) => {
  if (home.hidden || !$('audio-settings').hidden) return;
  if (event.key === 'Escape' && !$('credits-panel').hidden) { setCredits(false); return; }
  if (!$('credits-panel').hidden || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    step(event.key === 'ArrowRight' ? 1 : -1, document.activeElement?.classList.contains('mode-chip'));
    event.preventDefault();
    return;
  }
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  const buttons = [...dock.querySelectorAll('button')].filter((b) => !b.disabled && !b.hidden && b.getClientRects().length);
  if (!buttons.length) return;
  const i = buttons.indexOf(document.activeElement);
  const next = i < 0 ? 0 : (i + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
  buttons[next].focus();
  event.preventDefault();
});

addEventListener('pagehide', (event) => { if (!event.persisted) scene.dispose(); });

window.__titleHub = { select, step, refresh: () => { if (current === 'campaign') $('mode-card-blurb').textContent = campaignBlurb(); }, get mode() { return current; } };
select(current);
scene.setMode(current, true);
if (!home.hidden) $('mode-play').focus({ preventScroll: true });
