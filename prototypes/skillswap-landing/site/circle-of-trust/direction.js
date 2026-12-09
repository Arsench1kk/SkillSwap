import { mountCircleTrust } from './engine.js';

const tau = 2 * Math.PI;
const mix = (a, b, weight) => a + (b - a) * weight;

function glide(progress, start, end) {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return t * t * t * (t * (6 * t - 15) + 10);
}

const arc = fraction => Math.sin(Math.PI * fraction);

// Overlap the handoff and both confirmations in one physical cycle. The easing
// shoulders are at the start and end of the orbit, rather than at each chapter.
function circuit(progress) {
  const t = Math.max(0, Math.min(1, (progress - .285) / (.65 - .285)));
  const shoulder = .16;
  if (t < shoulder) return t * t / (2 * shoulder * (1 - shoulder));
  if (t > 1 - shoulder) return 1 - (1 - t) ** 2 / (2 * shoulder * (1 - shoulder));
  return (t - shoulder / 2) / (1 - shoulder);
}

function settle(progress, compact, owner, orbit) {
  const arsen = owner === 'arsen';
  const side = arsen ? -1 : 1;
  const coming = arsen ? glide(progress, .125, .317) : glide(progress, .151, .339);
  const leaving = arsen ? glide(progress, .66, .837) : glide(progress, .681, .84);
  const approach = arc(coming);
  const departure = arc(leaving);
  const angle = orbit * tau + (arsen ? -.09 : .12) * arc(orbit);
  const across = Math.cos(angle);
  const rise = Math.sin(angle);
  const depth = arsen ? .32 : -.32;
  const homeX = compact ? 2.50 : 4.13;
  const ringX = compact ? 1.69 : 2.08;
  const openingX = side * homeX;
  const openingY = arsen ? -.04 : .025;
  const openingZ = arsen ? .38 : -.30;
  const heldX = side * ringX * across;
  const heldY = .64 - side * (compact ? .98 : 1.09) * rise;
  const heldZ = depth * across + side * (compact ? 1.42 : 1.78) * rise;
  const finishZ = arsen ? .57 : -.28;

  const turn = arsen ? glide(progress, .302, .673) : glide(progress, .371, .735);
  const baseYaw = arsen ? -.28 : .29;
  const yaw = baseYaw + (arsen ? 1 : -1) * tau * turn
    + (arsen ? .12 : -.14) * approach - side * .21 * departure;
  const pitch = -.26 - .17 * approach + side * .26 * rise * coming * (1 - leaving)
    + (arsen ? -.20 : .14) * departure;
  const roll = side * .09 * (1 - coming + leaving)
    + side * .24 * rise * coming * (1 - leaving) - side * .13 * departure;
  return {
    position: [
      mix(mix(openingX, heldX, coming), openingX, leaving),
      mix(mix(openingY, heldY, coming), openingY, leaving)
        + (arsen ? .38 : .16) * approach + (arsen ? .13 : .43) * departure,
      mix(mix(openingZ, heldZ, coming), finishZ, leaving)
        + (arsen ? .36 : -.28) * approach + (arsen ? .74 : -.42) * departure,
    ],
    rotation: [pitch, yaw, roll],
    scale: compact ? (arsen ? .81 : .78) : (arsen ? 1.02 : .98),
  };
}

// Each impact uses scroll progress as its clock, including the quiet surface
// motion. Reverse scrolling recreates the same water at the same position.
const waterImpacts = [
  { start: .12, end: .315, center: [-.48, .43], distance: 4.2, strength: .116 },
  { start: .46, end: .595, center: [-.72, .02], distance: 3.55, strength: .143 },
  { start: .58, end: .89, center: [.08, .45], distance: 7.75, strength: .355 },
];

function waterPose(progress) {
  return {
    progress,
    waves: waterImpacts.map(({ start, end, center, distance, strength }) => {
      const time = Math.max(0, Math.min(1, (progress - start) / (end - start)));
      const attack = glide(time, 0, .036);
      const decay = Math.exp(-2.25 * time) * (1 - glide(time, .65, 1));
      const radius = .07 + distance * (1 - (1 - time) ** 1.18);
      return [...center, radius, strength * attack * decay];
    }),
  };
}

export function circlePose(progress, compact) {
  const orbit = circuit(progress);
  const focus = glide(progress, .115, .36) * (1 - glide(progress, .644, .87));
  // Give the raised orbit and its mirrored tail room without reducing the
  // scale of the coins at rest or changing any of their world transforms.
  const reflectionRoom = glide(progress, .165, .287) * (1 - glide(progress, .602, .682));
  const open = glide(progress, .657, .848);
  const release = glide(progress, .70, .94);
  const settleLight = arc(release);
  return {
    camera: {
      position: [
        .24 - .62 * focus + .17 * Math.sin(tau * orbit) + .23 * open,
        (compact ? 2.91 : 2.84) + .44 * focus + .39 * open,
        (compact ? 13.6 : 14.3) - .50 * focus + .85 * open,
      ],
      target: [.04 - .14 * focus, (compact ? -1.43 : -1.46) - .03 * focus - .13 * open, 0],
      fov: compact ? 32.5 + 7.1 * reflectionRoom : 36.5 + 5.4 * reflectionRoom,
      minAspect: compact ? 1.17 : 1.42,
    },
    coins: [settle(progress, compact, 'arsen', orbit), settle(progress, compact, 'aisha', orbit)],
    water: waterPose(progress),
    key: .73 + .12 * focus + .20 * settleLight,
    fill: .92 + .22 * focus + .10 * settleLight,
  };
}

mountCircleTrust({
  pose: circlePose,
  world: {
    floorY: -2.06,
    baseColor: 0x9cbed3,
    accentColor: 0x386f98,
    keyColor: 0xf8fbff,
    fillColor: 0xf8eddb,
    exposure: .98,
    environmentIntensity: .82,
  },
});
