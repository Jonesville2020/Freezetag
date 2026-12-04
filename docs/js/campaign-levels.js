// Campaign level data. Pure (no DOM) so node can test it. Levels are generated from per-world
// templates: each world is themed by one arena (the last world is a hedge-maze gauntlet), holds ten
// levels, and ends with a boss. Difficulty ramps with the level number.
//
// Level: { id, world, slot, name, mode, map, mazeSize, role, runners, seekers, time, rounds, cpuSkill,
//          boss, difficulty, stars: [{ type, value, text } x3], hint }
// - runners / seekers are the totals in the match, including you in your own role (like match setup).
// - time is seconds for the whole round (freeze) or per round (tag / outbreak); maze has no timer (0).
// - stars[0] is the clear condition; stars[1] and [2] are bonus goals that only count when it is met.

export const WORLD_SIZE = 10;
export const WORLD_COUNT = 8;
export const LEVEL_COUNT = WORLD_SIZE * WORLD_COUNT;
export const MODES = ['freeze', 'tag', 'outbreak', 'maze'];
export const ROLES = ['runner', 'seeker'];
export const SKILLS = ['toddler', 'kid', 'scout', 'legend'];
export const MAP_COUNT = 7;
export const LIMITS = { runners: [2, 14], seekers: [1, 3], time: [20, 180], rounds: [1, 5] };

export const MODE_INFO = {
  freeze: { label: 'Freeze Tag', icon: '❄' },
  tag: { label: 'Timed Tag', icon: '⏱' },
  outbreak: { label: 'Freeze Outbreak', icon: '☣' },
  maze: { label: 'Maze Dash', icon: '▦' },
};
export const MAP_NAMES = ['Street Circuit', 'Metro Plaza', 'Warehouse Run', 'Playground Park', 'Harbor Docks', 'Gymnasium', 'Chase Tag Arena'];

export const WORLDS = [
  { id: 1, name: 'Playground Park', emoji: '🌳', color: '#59c46a', map: 3, blurb: 'Warm up on the swings.' },
  { id: 2, name: 'Street Circuit', emoji: '🏙️', color: '#ff9a3c', map: 0, blurb: 'Dodge traffic cones and corners.' },
  { id: 3, name: 'Gymnasium', emoji: '🏀', color: '#5cc8ff', map: 5, blurb: 'Climb the mezzanine.' },
  { id: 4, name: 'Harbor Docks', emoji: '⚓', color: '#3da9fc', map: 4, blurb: 'Puddles and cargo crates.' },
  { id: 5, name: 'Warehouse Run', emoji: '📦', color: '#b27cff', map: 2, blurb: 'Pallets, pipes and shortcuts.' },
  { id: 6, name: 'Metro Plaza', emoji: '🚇', color: '#e5384c', map: 1, blurb: 'Rush hour in the plaza.' },
  { id: 7, name: 'Chase Tag Arena', emoji: '🏁', color: '#ff7fb5', map: 6, blurb: 'The parkour championship.' },
  { id: 8, name: 'Hedge Gauntlet', emoji: '🌿', color: '#4fb06a', map: null, blurb: 'The monster is waiting.' },
];

// Goal types: ok(stats, value) decides the goal, show(stats) is the achieved value for the results list.
const num = (v, digits = 0) => (Number.isFinite(v) ? v.toFixed(digits) : '0');
export const GOAL_TYPES = {
  clear: { ok: (s) => s.won, show: (s) => (s.won ? 'done' : 'not yet') },
  survive: { ok: (s) => !s.humanFrozen, show: (s) => (s.humanFrozen ? 'frozen' : 'free') },
  noneFrozen: { ok: (s) => s.frozenAtEnd <= 0, show: (s) => `${s.frozenAtEnd} frozen` },
  maxTagged: { ok: (s, v) => s.tagged <= v, show: (s) => `tagged ${s.tagged}×` },
  thaws: { ok: (s, v) => s.thaws >= v, show: (s) => `${s.thaws} thawed` },
  noHazard: { ok: (s, v) => s.hazardEntries <= v, show: (s) => `${s.hazardEntries} hazard hits` },
  freezeAllBy: { ok: (s, v) => s.won && s.finishTime <= v, show: (s) => (s.won ? `${num(s.finishTime, 1)}s` : 'no') },
  escapeUnder: { ok: (s, v) => s.won && s.finishTime <= v, show: (s) => (s.won ? `${num(s.finishTime, 1)}s` : 'no') },
  tagsMade: { ok: (s, v) => s.tagsMade >= v, show: (s) => `${s.tagsMade} frozen` },
  itTime: { ok: (s, v) => s.score <= v, show: (s) => `${num(s.score, 1)}s IT` },
  survival: { ok: (s, v) => s.score >= v, show: (s) => `${num(s.score, 1)}s` },
  maxCloseCalls: { ok: (s, v) => s.closeCalls <= v, show: (s) => `${s.closeCalls} lunges` },
};

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export function goalText(type, value, mode = 'freeze', role = 'runner') {
  switch (type) {
    case 'clear':
      return mode === 'maze' ? 'Escape the maze' : mode === 'tag' ? 'Finish with at most the average IT time'
        : role === 'seeker' ? 'Freeze every runner' : 'Survive until the timer ends';
    case 'survive': return 'Be free (not frozen) when the round ends';
    case 'noneFrozen': return 'Finish with nobody frozen';
    case 'maxTagged': return value === 0 ? 'Never get tagged' : `Get tagged at most ${plural(value, 'time')}`;
    case 'thaws': return `Thaw at least ${plural(value, 'friend')}`;
    case 'noHazard': return 'Stay out of mud, puddles and sand';
    case 'freezeAllBy': return `Freeze everyone in under ${value}s`;
    case 'escapeUnder': return `Escape in under ${value}s`;
    case 'tagsMade': return `Freeze at least ${plural(value, 'runner')} yourself`;
    case 'itTime': return `Be IT for at most ${value}s in total`;
    case 'survival': return `Stay free for at least ${value}s in total`;
    case 'maxCloseCalls': return value === 0 ? 'Never let the monster wind up on you' : `Let the monster lunge at you at most ${plural(value, 'time')}`;
    default: return 'Mystery goal';
  }
}

const lerp = (a, b, t) => a + (b - a) * t;
const r5 = (v) => Math.round(v / 5) * 5;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Slot kinds: fr/fs freeze tag as runner/seeker, tr/ts timed tag starting not-IT/IT, ob outbreak,
// mz maze, boss* the tenth level of each world.
const PATTERNS = [
  ['fr', 'fs', 'fr', 'mz', 'tr', 'fs', 'ob', 'ts', 'fr', 'bossRun'],
  ['fr', 'fs', 'ob', 'tr', 'mz', 'fr', 'ts', 'fs', 'ob', 'bossSeek'],
  ['tr', 'fr', 'fs', 'mz', 'ob', 'fs', 'ts', 'fr', 'tr', 'bossRun'],
  ['fs', 'fr', 'ob', 'ts', 'mz', 'fr', 'tr', 'fs', 'ob', 'bossMaze'],
  ['fr', 'ob', 'fs', 'tr', 'fr', 'mz', 'ts', 'fr', 'fs', 'bossSeek'],
  ['fs', 'tr', 'fr', 'ob', 'mz', 'fs', 'fr', 'ts', 'ob', 'bossRun'],
  ['fr', 'fs', 'tr', 'ob', 'fr', 'ts', 'mz', 'fs', 'fr', 'bossSeek'],
  ['mz', 'fr', 'mz', 'ob', 'fs', 'mz', 'tr', 'ts', 'fr', 'bossMaze'],
];

const NAMES = {
  fr: ['Run For It', 'Stay Thawed', 'Dodge Squad', 'Fast Feet', 'Last Runner Standing', 'Slippery Escape'],
  fs: ['Freeze Patrol', 'Ice Hunter', 'Cold Snap', 'Tag Team', 'Brain Freeze', 'Deep Freeze'],
  tr: ['Hot Potato', 'Pass It On', 'Not It!', 'Keep Away'],
  ts: ['You Are IT', 'Pass the Chill', 'Quick Tag', 'Tag Back'],
  ob: ['Outbreak Alert', 'Rescue Rush', 'Patient Zero', 'Thaw Brigade'],
  mz: ['Hedge Hop', 'Garden Dash', 'Lost in the Leaves', 'Monster Maze', 'Exit Strategy'],
  bossRun: ['BOSS: Seeker Squad', 'BOSS: The Hunting Pack', 'BOSS: No Mercy'],
  bossSeek: ['BOSS: Runaway Crowd', 'BOSS: Freeze Them All', 'BOSS: Great Escape'],
  bossMaze: ['BOSS: The Hedge Beast', 'BOSS: Monster Mash'],
};
const HINTS = {
  fr: 'Seekers freeze you on touch. Duck behind walls, jump low obstacles and stand near frozen friends to thaw them.',
  fs: 'Chase the runners down. Walls block sight, so cut off corners and use your speed edge.',
  tr: 'Whoever is IT passes it on by touching someone. Keep your total IT time the lowest.',
  ts: 'You start as IT. Tag a runner quickly to pass it on, then stay away.',
  ob: 'Frozen runners turn into seekers after 8 seconds. Rescue them in time and keep your own survival score high.',
  mz: 'Find the glowing exit. After 12 seconds a fast monster with a short reach starts hunting: sidestep its lunge.',
  bossRun: 'Boss fight! A pack of sharp seekers wants you. Stay free and rescue your friends.',
  bossSeek: 'Boss fight! A crowd of clever runners and no help. Be quick.',
  bossMaze: 'Boss fight! A big maze and a monster on your tail. Keep moving.',
};

const goal = (type, value, mode, role) => ({ type, value, text: goalText(type, value, mode, role) });

function build(id) {
  const world = Math.ceil(id / WORLD_SIZE), slot = (id - 1) % WORLD_SIZE;
  const d = (id - 1) / (LEVEL_COUNT - 1);
  const kind = PATTERNS[world - 1][slot];
  const boss = slot === WORLD_SIZE - 1;
  const w = WORLDS[world - 1];
  const variant = (world + slot) % 3;
  let skill = d < 0.04 ? 0 : d < 0.4 ? 1 : d < 0.75 ? 2 : 3;
  if (boss) skill = Math.min(3, skill + 1);
  const baseMap = w.map ?? [3, 0, 5, 4, 2, 1, 6][slot % 7];

  const level = {
    id, world, slot, name: '', mode: 'freeze', map: baseMap, mazeSize: 7, role: 'runner', runners: 4, seekers: 1,
    time: 60, rounds: 1, cpuSkill: SKILLS[skill], boss, difficulty: Math.round((1 + 9 * d + (boss ? 0.75 : 0)) * 100) / 100,
    stars: [], hint: HINTS[kind],
  };
  const pool = NAMES[kind];
  level.name = pool[(id + world) % pool.length];
  const set = (mode, role, stars) => {
    level.mode = mode; level.role = role;
    level.stars = stars.map(([type, value]) => goal(type, value, mode, role));
  };

  if (kind === 'fr' || kind === 'bossRun') {
    const isBoss = kind === 'bossRun';
    level.runners = isBoss ? Math.round(lerp(6, 10, d)) : Math.round(lerp(4, 9, d));
    level.seekers = isBoss ? 3 : d < 0.2 ? 1 : d < 0.5 ? 2 : 3;
    level.time = r5(isBoss ? lerp(60, 90, d) : lerp(40, 90, d));
    const tagged = Math.round(lerp(3, 1, d));
    if (id === 1) set('freeze', 'runner', [['clear'], ['survive'], ['maxTagged', 0]]);
    else if (isBoss) set('freeze', 'runner', [['clear'], ['survive'], ['maxTagged', d < 0.5 ? 2 : 1]]);
    else if (variant === 0) set('freeze', 'runner', [['clear'], ['survive'], ['thaws', Math.ceil(lerp(1, 3, d))]]);
    else if (variant === 1) set('freeze', 'runner', d < 0.5 ? [['clear'], ['maxTagged', tagged], ['noneFrozen']] : [['clear'], ['maxTagged', 1], ['maxTagged', 0]]);
    else set('freeze', 'runner', [['clear'], ['noHazard', 0], ['maxTagged', tagged]]);
  } else if (kind === 'fs' || kind === 'bossSeek') {
    const isBoss = kind === 'bossSeek';
    const R = isBoss ? Math.round(lerp(9, 12, d)) : Math.round(lerp(3, 9, d));
    level.runners = R;
    level.seekers = isBoss || d >= 0.5 ? 1 : 2;
    level.time = clamp(r5((30 + 9 * R) * lerp(1.05, 0.7, d) * (isBoss ? 1.1 : 1)), 40, 180);
    const by = (f) => r5(level.time * f);
    if (level.seekers > 1) set('freeze', 'seeker', [['clear'], ['tagsMade', Math.ceil(R * lerp(0.4, 0.7, d))], ['freezeAllBy', by(lerp(0.8, 0.65, d))]]);
    else if (variant === 1 && !isBoss) set('freeze', 'seeker', [['clear'], ['noHazard', 0], ['freezeAllBy', by(0.65)]]);
    else set('freeze', 'seeker', [['clear'], ['freezeAllBy', by(lerp(0.8, 0.7, d))], ['freezeAllBy', by(lerp(0.6, 0.5, d))]]);
  } else if (kind === 'tr' || kind === 'ts') {
    level.rounds = d < 0.35 ? 2 : 3;
    level.time = r5(lerp(25, 35, d));
    level.runners = Math.round(lerp(3, 6, d));
    const total = level.rounds * level.time;
    if (kind === 'tr') set('tag', 'runner', [['clear'], ['itTime', r5(total * lerp(0.3, 0.12, d))], ['maxTagged', d < 0.5 ? 1 : 0]]);
    // The IT starter can never post the lowest IT time (others stay at 0), so its clear goal is an IT-time cap.
    else set('tag', 'seeker', [['itTime', r5(total * lerp(0.5, 0.35, d))], ['itTime', r5(total * lerp(0.3, 0.15, d))], ['maxTagged', d < 0.5 ? 2 : 1]]);
  } else if (kind === 'ob') {
    level.rounds = 2;
    level.time = r5(lerp(45, 75, d));
    level.runners = Math.round(lerp(4, 8, d));
    const max = level.rounds * level.time;
    const bonus = variant === 1 ? ['maxTagged', Math.round(lerp(3, 1, d))] : ['thaws', Math.ceil(lerp(1, 2, d))];
    set('outbreak', 'runner', [['survival', Math.round(max * lerp(0.35, 0.5, d))], bonus, ['survival', Math.round(max * lerp(0.7, 0.85, d))]]);
  } else {
    const isBoss = kind === 'bossMaze';
    level.map = null;
    level.mode = 'maze';
    level.mazeSize = isBoss || d >= 0.3 ? 7 : 5;
    level.runners = 1; level.seekers = 0; level.time = 0;
    const par = level.mazeSize === 5 ? r5(lerp(85, 50, d)) : r5(lerp(isBoss ? 120 : 135, isBoss ? 80 : 85, d));
    set('maze', 'runner', [['clear'], ['escapeUnder', par], ['maxCloseCalls', isBoss ? (d < 0.9 ? 1 : 0) : d < 0.3 ? 2 : d < 0.6 ? 1 : 0]]);
  }
  // World 1 retunes from bot playtests.
  if (id === 3) level.stars[2] = goal('thaws', 1, level.mode, level.role);
  if (id === 7) level.stars[2] = goal('survival', 50, level.mode, level.role);
  if (id === 10) { level.seekers = 2; level.cpuSkill = 'kid'; }
  return level;
}

export const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => build(i + 1));

// Hand tuning from bot playtests: replaces counts and goals the templates got wrong for one level.
function tuneLevel(id, patch, stars) {
  const level = LEVELS[id - 1];
  Object.assign(level, patch);
  if (stars) level.stars = stars.map(([type, value]) => goal(type, value, level.mode, level.role));
}
// World 2 (Street Circuit)
tuneLevel(11, {}, [['clear'], ['noHazard', 0], ['maxTagged', 1]]);
tuneLevel(13, {}, [['survival', 30], ['survival', 45], ['survival', 60]]);
tuneLevel(16, {}, [['clear'], ['thaws', 2], ['maxTagged', 0]]);
tuneLevel(18, { runners: 6, time: 75 }, [['clear'], ['tagsMade', 3], ['freezeAllBy', 55]]);
tuneLevel(19, {}, [['survival', 35], ['survival', 48], ['survival', 60]]);
tuneLevel(20, { runners: 9, seekers: 2, time: 120 }, [['clear'], ['freezeAllBy', 95], ['freezeAllBy', 70]]);
// World 7 (Chase Tag Arena)
tuneLevel(61, { seekers: 1, time: 60 });
tuneLevel(62, { runners: 6, seekers: 2, time: 80 }, [['clear'], ['freezeAllBy', 55], ['freezeAllBy', 35]]);
tuneLevel(63, { cpuSkill: 'scout' }, [['clear'], ['itTime', 8], ['maxTagged', 0]]);
tuneLevel(64, { cpuSkill: 'kid' }, [['survival', 35], ['maxTagged', 2], ['survival', 70]]);
tuneLevel(65, { seekers: 1, time: 70 });
tuneLevel(66, { cpuSkill: 'kid' }, [['clear'], ['itTime', 8], ['maxTagged', 0]]);
tuneLevel(67, {}, [['clear'], ['escapeUnder', 75], ['maxCloseCalls', 2]]);
tuneLevel(68, { runners: 7, seekers: 2, time: 75 }, [['clear'], ['freezeAllBy', 45], ['freezeAllBy', 30]]);
tuneLevel(69, { seekers: 1, time: 70 }, [['clear'], ['survive'], ['thaws', 2]]);
tuneLevel(70, { runners: 9, seekers: 2, time: 115 }, [['clear'], ['freezeAllBy', 80], ['freezeAllBy', 60]]);
// Worlds 3 and 4 retunes from bot playtests.
tuneLevel(22, { seekers: 1 }, [['clear'], ['maxTagged', 2], ['thaws', 2]]);
tuneLevel(28, { seekers: 1 }, [['clear'], ['maxTagged', 2], ['noneFrozen']]);
tuneLevel(25, {}, [['survival', 35], ['maxTagged', 2], ['survival', 60]]);
tuneLevel(30, { runners: 8, seekers: 2, cpuSkill: 'kid', time: 75 });
tuneLevel(33, {}, [['survival', 40], ['thaws', 2], ['survival', 70]]);
tuneLevel(38, {}, [['clear'], ['tagsMade', 3], ['freezeAllBy', 55]]);
// Worlds 5, 6 and 8: bots were wiped out by three seekers or by legend CPUs, so these are eased.
tuneLevel(41, { runners: 8, seekers: 2, time: 70 });
tuneLevel(45, { runners: 8, seekers: 2, time: 75 }, [['clear'], ['survive'], ['thaws', 2]]);
tuneLevel(48, { runners: 8, seekers: 2, time: 75 }, [['clear'], ['survive'], ['thaws', 2]]);
tuneLevel(50, { cpuSkill: 'scout' });
tuneLevel(51, { runners: 4, time: 75 }, [['clear'], ['freezeAllBy', 60], ['freezeAllBy', 45]]);
tuneLevel(56, { runners: 4, time: 75 }, [['clear'], ['freezeAllBy', 60], ['freezeAllBy', 45]]);
tuneLevel(53, { runners: 8, seekers: 2, time: 80 });
tuneLevel(57, { runners: 9, seekers: 2, time: 80 }, [['clear'], ['survive'], ['thaws', 2]]);
tuneLevel(60, { runners: 10, seekers: 2, time: 85, cpuSkill: 'scout' });
tuneLevel(54, { cpuSkill: 'kid' }, [['survival', 40], ['thaws', 2], ['survival', 75]]);
tuneLevel(59, { cpuSkill: 'kid' }, [['survival', 40], ['thaws', 2], ['survival', 75]]);
tuneLevel(58, {}, [['itTime', 35], ['itTime', 22], ['maxTagged', 1]]);
tuneLevel(72, { runners: 10, seekers: 2, time: 85 }, [['clear'], ['survive'], ['thaws', 2]]);
tuneLevel(74, { cpuSkill: 'kid' }, [['survival', 45], ['thaws', 2], ['survival', 80]]);
tuneLevel(75, { runners: 7, cpuSkill: 'scout' }, [['clear'], ['freezeAllBy', 65], ['freezeAllBy', 50]]);
tuneLevel(77, { cpuSkill: 'scout' });
tuneLevel(78, { cpuSkill: 'scout' }, [['itTime', 35], ['itTime', 20], ['maxTagged', 1]]);
tuneLevel(79, { runners: 12, seekers: 2, time: 50 });
export const levelById = (id) => LEVELS[Number(id) - 1] ?? null;
export const worldLevels = (worldId) => LEVELS.filter((level) => level.world === worldId);
