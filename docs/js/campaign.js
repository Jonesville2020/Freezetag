// Campaign evaluator, match-config builder and progress store. Pure (no DOM): storage is injected.
import { GOAL_TYPES, LEVELS, LEVEL_COUNT, levelById } from './campaign-levels.js?v=camp1';

export const STORAGE_KEY = 'ft3d-campaign';

// The counters main.js fills in while a campaign match runs.
export const createStats = () => ({
  elapsed: 0, tagged: 0, tagsMade: 0, thaws: 0, frozenAtEnd: 0, humanFrozen: false,
  hazardTime: 0, hazardEntries: 0, closeCalls: 0, won: false, finishTime: 0, score: 0,
});

export function checkGoal(goal, stats) {
  const type = GOAL_TYPES[goal?.type];
  return Boolean(type?.ok(stats, goal.value));
}

// Returns { cleared, stars: [bool x3], reasons: [{ ok, text, detail }] }. Bonus stars need the clear.
export function evaluateLevel(level, stats) {
  const s = { ...createStats(), ...stats };
  const cleared = checkGoal(level.stars[0], s);
  const stars = level.stars.map((goal, i) => (i === 0 ? cleared : cleared && checkGoal(goal, s)));
  const reasons = level.stars.map((goal, i) => ({ ok: stars[i], text: goal.text, detail: GOAL_TYPES[goal.type]?.show(s) ?? '' }));
  return { cleared, stars, reasons };
}

export const starCount = (stars) => stars.filter(Boolean).length;

// level -> the config object startMatch() expects (same shape as readConfig() in main.js).
export function levelConfig(level) {
  return {
    role: level.role, roles: [level.role], mode: level.mode, mazeSize: level.mazeSize, map: level.map ?? 0,
    runners: level.runners, seekers: level.seekers, duration: level.time || 120, rounds: level.rounds,
    level: level.cpuSkill, rescue: true, players: 1, campaign: level.id,
  };
}

// ---- progress: per level a bitmask of the star goals ever achieved (bit 0 = clear) -----------
const maskOf = (stars) => stars.reduce((m, on, i) => m | (on ? 1 << i : 0), 0);
const bits = (mask) => [0, 1, 2].map((i) => Boolean(mask & (1 << i)));

export function emptyProgress() { return { v: 1, marks: {} }; }

// Accepts missing / corrupted storage, the current {v:1, marks} shape and a bare { id: mask } map.
export function sanitizeProgress(raw) {
  const progress = emptyProgress();
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw.marks && typeof raw.marks === 'object' ? raw.marks : raw) : {};
  for (const [key, value] of Object.entries(source)) {
    const id = Number(key), mask = Number(value);
    if (Number.isInteger(id) && id >= 1 && id <= LEVEL_COUNT && Number.isInteger(mask) && (mask & 7) > 0) progress.marks[id] = mask & 7;
  }
  return progress;
}

export function loadProgress(storage = globalThis.localStorage) {
  try { return sanitizeProgress(JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null')); } catch { return emptyProgress(); }
}
export function saveProgress(progress, storage = globalThis.localStorage) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify(progress)); return true; } catch { return false; }
}

export const marksOf = (progress, id) => bits(progress.marks[id] ?? 0);
export const starsOf = (progress, id) => starCount(marksOf(progress, id));
export const isCleared = (progress, id) => Boolean((progress.marks[id] ?? 0) & 1);
// A level opens when the one before it is cleared. Stars never gate progress.
export const isUnlocked = (progress, id) => id >= 1 && id <= LEVEL_COUNT && (id === 1 || isCleared(progress, id - 1));
export const totalStars = (progress) => LEVELS.reduce((sum, level) => sum + starsOf(progress, level.id), 0);
export const maxStars = () => LEVEL_COUNT * 3;
export const clearedCount = (progress) => LEVELS.filter((level) => isCleared(progress, level.id)).length;
// First unlocked level that is not cleared yet, or null when the campaign is complete.
export const nextLevelId = (progress) => LEVELS.find((level) => isUnlocked(progress, level.id) && !isCleared(progress, level.id))?.id ?? null;

// Merges one result into the progress (best goals are kept) and describes what changed.
export function recordResult(progress, id, stars) {
  const before = progress.marks[id] ?? 0;
  const after = before | maskOf(stars);
  if (after) progress.marks[id] = after;
  const firstClear = !(before & 1) && Boolean(after & 1);
  return {
    firstClear,
    newStars: starCount(bits(after)) - starCount(bits(before)),
    best: starCount(bits(after)),
    unlockedNext: firstClear && id < LEVEL_COUNT ? id + 1 : null,
  };
}

export { levelById };
