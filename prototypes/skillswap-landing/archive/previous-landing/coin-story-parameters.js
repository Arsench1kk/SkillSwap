// Coordinates are fractions of the coin stage. Each guarantee has an independent orbit.
export const coinOrbit = Object.freeze({
  centers: Object.freeze([.27, .73]),
  centerY: .50,
  radiusX: .12,
  radiusY: .19,
  rollDegrees: 180,
  leadInPx: 112,
  bonusStart: .18,
  bonusEnd: .78,
});

const clamp = value => Math.min(1, Math.max(0, value));
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

// 0: available, 1: reserved, 2: both lessons, 3: return, 4: optional reward.
export function coinPose(progress, owner) {
  const side = owner ? 1 : -1;
  const reserve = smooth(progress);
  const released = smooth(progress - 2);
  const angle = Math.PI * (reserve + released);
  return {
    x: coinOrbit.centers[owner] + Math.cos(angle) * coinOrbit.radiusX * side,
    y: coinOrbit.centerY + Math.sin(angle) * coinOrbit.radiusY * side,
    turn: side * coinOrbit.rollDegrees * (smooth(progress - 1) + released),
    reward: smooth((progress - 3 - coinOrbit.bonusStart) / (coinOrbit.bonusEnd - coinOrbit.bonusStart)),
  };
}
