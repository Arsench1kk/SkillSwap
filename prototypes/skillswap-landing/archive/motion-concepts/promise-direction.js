import { mountCoinConcept } from './motion-engine.js';

const clamp = (value) => Math.max(0, Math.min(1, value));
const ramp = (progress, start, end) => clamp((progress - start) / (end - start));
const glide = (progress, start, end) => {
  const t = ramp(progress, start, end);
  return t * t * t * (t * (6 * t - 15) + 10);
};
const arc = (fraction) => Math.sin(Math.PI * fraction);
const mix = (a, b, t) => a + (b - a) * t;

export function promisePose(progress, compact) {
  const aIn = glide(progress, .124, .327);
  const bIn = glide(progress, .154, .333);
  const aOut = glide(progress, .682, .835);
  const bOut = glide(progress, .651, .817);
  const firstLesson = glide(progress, .435, .475);
  const secondLesson = glide(progress, .555, .595);
  const hold = (1 - aOut) * (1 - bOut);
  const focus = glide(progress, .085, .365) * (1 - glide(progress, .646, .86));
  const open = glide(progress, .638, .84);
  const sealTone = firstLesson * .10 + secondLesson * .16;
  const releaseLight = arc(glide(progress, .688, .882));
  const ripple = glide(progress, .727, .905);
  const homeA = compact ? -2.82 : -4.16;
  const homeB = compact ? 2.75 : 4.23;
  const reserveA = compact ? -1.60 : -1.75;
  const reserveB = compact ? 1.65 : 1.82;

  return {
    camera: {
      position: [
        .87 - 1.38 * focus + .22 * open,
        2.48 + .56 * focus - .34 * open,
        (compact ? 16.3 : 14.45) - .72 * focus + .82 * open,
      ],
      target: [
        -.12 + .18 * focus,
        -.56 + .19 * focus - .12 * open,
        0,
      ],
      fov: compact ? 30 : 32,
    },
    coins: [
      {
        position: [
          mix(mix(homeA, reserveA, aIn), homeA, aOut) + .34 * arc(aIn),
          mix(mix(-.16, .34, aIn), -.24, aOut) + .46 * arc(aIn) - .28 * arc(aOut) + .16 * secondLesson * hold,
          mix(mix(.64, .15, aIn), .82, aOut) - .67 * arc(aIn) + 1.13 * arc(aOut),
        ],
        rotation: [
          mix(mix(-.31, -.19, aIn), -.23, aOut) + .11 * arc(aOut),
          mix(mix(-.16, .15, aIn), -.21, aOut) - .24 * arc(aIn) + .24 * arc(aOut) + .13 * firstLesson * hold,
          mix(mix(.12, -.09, aIn), .09, aOut) - .12 * arc(aOut),
        ],
        scale: compact ? .79 : .98,
      },
      {
        position: [
          mix(mix(homeB, reserveB, bIn), homeB, bOut) - .24 * arc(bOut),
          mix(mix(-.02, .17, bIn), -.03, bOut) - .17 * arc(bIn) + .52 * arc(bOut) - .12 * firstLesson * hold,
          mix(mix(-.48, -.12, bIn), -.38, bOut) + .92 * arc(bIn) - .68 * arc(bOut),
        ],
        rotation: [
          mix(mix(-.20, -.26, bIn), -.17, bOut) - .15 * arc(bIn) + .1 * arc(bOut),
          mix(mix(.25, .12, bIn), .23, bOut) + .22 * arc(bIn) - .19 * arc(bOut) - .10 * secondLesson * hold,
          mix(mix(-.10, .03, bIn), -.11, bOut) + .11 * arc(bOut),
        ],
        scale: compact ? .77 : .94,
      },
    ],
    ripple: {
      x: .3,
      z: .34,
      radius: .58 + 5.1 * ripple,
      strength: .59 * arc(ripple),
    },
    key: .82 + sealTone * hold + .34 * releaseLight,
    fill: .80 + .20 * firstLesson * hold + .12 * releaseLight,
  };
}

mountCoinConcept({
  id: 'promise',
  world: {
    floorY: -2.05,
    atmosphere: 'water',
    baseColor: 0x182c3b,
    accentColor: 0x89aec1,
    keyColor: 0xf2f7fe,
    fillColor: 0xffd7af,
    exposure: .98,
    environmentIntensity: .79,
  },
  pose: promisePose,
});
