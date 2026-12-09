import { mountCoinConcept } from './motion-engine.js';

const mix = (from, to, amount) => from + (to - from) * amount;

// Linear travel with gradual departures and landings on either end.
function travel(progress, start, stop) {
  const t = Math.min(1, Math.max(0, (progress - start) / (stop - start)));
  const shoulder = .2;
  if (t < shoulder) return t * t / (2 * shoulder * (1 - shoulder));
  if (t > 1 - shoulder) return 1 - (1 - t) ** 2 / (2 * shoulder * (1 - shoulder));
  return (t - shoulder / 2) / (1 - shoulder);
}

function clearPose(progress, compact) {
  const leftIn = travel(progress, .12, .305);
  const rightIn = travel(progress, .151, .34);
  const leftOut = travel(progress, .685, .84);
  const rightOut = travel(progress, .65, .805);
  const leftHold = leftIn - leftOut;
  const rightHold = rightIn - rightOut;
  const leftLift = Math.sin(Math.PI * leftIn) * .10 + Math.sin(Math.PI * leftOut) * .20;
  const rightLift = Math.sin(Math.PI * rightIn) * .16 + Math.sin(Math.PI * rightOut) * .12;
  const outerX = compact ? 2.50 : 6.90;
  const reserveX = compact ? 1.43 : 1.99;
  const unit = compact ? .76 : 1.00;
  const foot = -1.65 + 1.48 * unit;

  return {
    camera: {
      position: compact ? [.03, 4.0, 13.65] : [.08, 4.8, 17.2],
      target: [0, -.41, 0],
      fov: compact ? 26 : 24,
    },
    coins: [
      {
        position: [mix(-outerX, -reserveX, leftHold), foot + leftLift, mix(.28, -.15, leftHold)],
        rotation: [-.24 - leftLift * .31, mix(-.33, -.11, leftHold), mix(-.06, .04, leftHold)],
        scale: unit,
      },
      {
        position: [mix(outerX, reserveX, rightHold), foot + rightLift, mix(-.36, .36, rightHold)],
        rotation: [-.23 - rightLift * .24, mix(.29, .10, rightHold), mix(.06, -.025, rightHold)],
        scale: unit,
      },
    ],
    key: 1.07 + .08 * (leftLift + rightLift),
    fill: .7,
  };
}

mountCoinConcept({
  id: 'clear',
  world: {
    floorY: -1.65,
    atmosphere: 'paper',
    baseColor: 0xeeeae1,
    accentColor: 0x62718b,
    keyColor: 0xfff4df,
    fillColor: 0xe3eeff,
    exposure: 1.05,
    environmentIntensity: .86,
  },
  pose: clearPose,
});
