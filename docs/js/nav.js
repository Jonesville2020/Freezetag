const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Walks toward a goal using direct steering when clear and A* waypoints otherwise.
// Shared by CPU players and tap/click-to-move.
export class Navigator {
  constructor() {
    this.path = []; this.goal = null; this.repath = 0;
    this.climb = { vault: Infinity, mantle: Infinity }; // extra A* cost for hopping obstacles / ledges (Infinity = never)
    this.act = null; this.jump = false;
  }

  reset() { this.path = []; this.goal = null; this.repath = 0; this.act = null; this.jump = false; }

  // Returns a unit direction (or zero when within arrival distance). `pos.y` / `goal.y` select the level on
  // multi-level maps; afterwards `act` is 'climb' while the next step is a vault/mantle and `jump` asks for a jump.
  steer(world, pos, goal, dt) {
    this.repath -= dt;
    this.act = null; this.jump = false;
    const py = pos.y ?? 0, gy = goal.y ?? py;
    const levels = Math.abs(gy - py) > 0.6;
    const d = dist(pos, goal);
    if (d < 0.35 && !levels) return { x: 0, z: 0 };
    let target = goal;
    if (d > 1.5 || levels || world.blocked(pos.x, pos.z, goal.x, goal.z, 0.45, 'move', py, gy)) {
      const direct = !levels && d < 9 && !world.blocked(pos.x, pos.z, goal.x, goal.z, 0.5, 'move', py, gy) && !world.zoneOnSegment?.(pos.x, pos.z, goal.x, goal.z, py);
      if (!direct) {
        const moved = !this.goal || dist(this.goal, goal) > 2.5 || Math.abs((this.goal.y ?? 0) - gy) > 0.6;
        if (moved || this.repath <= 0 || !this.path.length) {
          this.path = world.path(pos.x, pos.z, goal.x, goal.z, py, gy, this.climb);
          this.goal = { x: goal.x, z: goal.z, y: gy };
          this.repath = 0.5 + Math.random() * 0.4;
        }
        while (this.path.length > 1 && dist(pos, this.path[0]) < 0.9 && Math.abs((this.path[0].y ?? py) - py) < 0.7) this.path.shift();
        if (this.path.length) {
          target = this.path[0];
          const special = target.via === 'vault' || target.via === 'mantle';
          if (special) {
            this.act = 'climb';
            if (target.via === 'mantle' && dist(pos, target) < 1.9) this.jump = true;
          } else {
            for (let i = 1; i < Math.min(this.path.length, 6); i++) {
              const p = this.path[i];
              if (p.via !== 'walk' && p.via !== undefined) break;
              if (Math.abs((p.y ?? 0) - py) > 0.6) break;
              if (world.blocked(pos.x, pos.z, p.x, p.z, 0.45, 'move', py, p.y ?? py) || world.zoneOnSegment?.(pos.x, pos.z, p.x, p.z, py)) break;
              target = p;
            }
          }
        }
      }
    }
    const dx = target.x - pos.x, dz = target.z - pos.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }
}
