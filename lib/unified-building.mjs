// Plan X/Z correspond to Blender X/Y. Heights are the finished walking surfaces.
export const LEVELS = [0, 2.9, 5.8];
export const STAIR = { centerX: 1.24, turnEnd: 1.18, exit: 3.94, risers: 16, going: .23, rise: 2.9 / 16, finish: .012 };
const eyeHeight = 1.65;
function treadAt(x, z) {
  if (z >= STAIR.turnEnd && z < STAIR.exit && x >= .10 && x <= 1.10)
    return 4 + Math.min(11, Math.floor((z - STAIR.turnEnd) / STAIR.going));
  if (x < .10 || x > STAIR.centerX || z < .04 || z >= STAIR.turnEnd) return 0;
  const dx = STAIR.centerX - x, dz = STAIR.turnEnd - z;
  if (Math.hypot(dx, dz) < .14) return 0;
  return 1 + Math.min(2, Math.floor(Math.atan2(dx, dz) / (Math.PI / 6)));
}
export function resolveUnifiedStep(position, next) {
  const {x,z} = next, previous = position.y - eyeHeight;
  if (x < .22 || x > 7.58 || z < .19 || z > 9.25) return null;
  const turn = z < STAIR.turnEnd;
  const inVoid = z >= .025 && z < STAIR.exit && x >= .08 && x < (turn ? 1.24 : 1.13);
  const tread = treadAt(x,z);
  let candidates;
  if (tread) {
    // Keep a body-width margin to the rails. The first riser and north exits stay open.
    if (turn && Math.hypot(1.24-x,1.18-z)<.32 || !turn && x>.93) return null;
    candidates = [0,2.9].map(base=>base+STAIR.finish+tread*STAIR.rise);
  } else {
    if (inVoid) return null;
    if (z>1.045 && z<3.94 && x>1.10 && x<(turn?1.41:1.32)) return null;
    if (previous>5.6 && z<1.2 && x>1.1 && x<1.41) return null;
    candidates = LEVELS.map(z=>z+STAIR.finish);
  }
  const elevation=candidates.reduce((best,h)=>Math.abs(h-previous)<Math.abs(best-previous)?h:best);
  if (Math.abs(elevation-previous)>.204) return null;
  return {x,z,elevation,floorIndex:Math.min(2,Math.max(0,Math.floor((elevation+.001)/2.9)))};
}

