import { createCoinRenderer } from './motion-renderer.js';

const fallbackFront = new URL('../../site/assets/coins/a-front.webp', import.meta.url).href;
const fallbackBack = new URL('../../site/assets/coins/a-back.webp', import.meta.url).href;

const landmarks = {
  available: 0,
  promise: .32,
  lessons: .59,
  release: .85,
  reward: 1,
};

const copy = {
  available: ['Available', '300 SC each', 'Arsen and Aisha each start with 300 SC available. Nothing is reserved.'],
  promise: ['Reserve', '100 SC each, set aside', 'Both accept the exchange. The reserve stays with its owner until both lessons are confirmed.'],
  lessons: [
    ['Two lessons', 'Both guarantees stay reserved', 'They each teach one lesson. Each guarantee stays in reserve while the lessons are confirmed.'],
    ['Two lessons', 'One lesson confirmed', 'The first obligation is complete. Both guarantees stay in reserve until the second is confirmed.'],
    ['Two lessons', 'Both lessons confirmed', 'Both obligations are complete. Each person can now get their own 100 SC back.'],
  ],
  release: [
    ['Release', 'The guarantees return', 'The reserved amounts are moving back to their owners.'],
    ['Release', '300 SC available again', 'Each person has their own 100 SC back. Both balances return to 300 SC available.'],
  ],
  reward: [
    ['Reward', 'A separate reward', 'An eligible exchange earns 10 SC each on top of the returned guarantee.'],
    ['Reward', '+10 SC each, if eligible', 'In the eligible example, the reward takes each available balance from 300 to 310 SC.'],
    ['Reward', '300 SC without a reward', 'The guarantees still return in full. This example shows the balance without the optional reward.'],
  ],
};

const clamp = value => Math.max(0, Math.min(1, value));

function describe(progress, eligible) {
  const lessons = progress >= .58 ? 2 : progress >= .46 ? 1 : 0;
  const held = progress >= .12 && progress < .84;
  const returned = progress >= .84;
  const reward = eligible && progress >= .94 ? 10 : 0;
  const phase = progress < .12 ? 'available'
    : progress < .37 ? 'promise'
      : progress < .65 ? 'lessons'
        : progress < .90 ? 'release' : 'reward';
  let text = copy[phase];
  if (phase === 'lessons') text = text[lessons];
  if (phase === 'release') text = text[Number(returned)];
  if (phase === 'reward') text = text[eligible ? Number(reward > 0) : 2];
  return { progress, phase, lessons, held, returned, reward, eligible, available: (held ? 200 : 300) + reward,
    reserved: held ? 100 : 0, label: text[0], title: text[1], copy: text[2] };
}

export function mountCoinConcept(concept) {
  const root = document.querySelector('[data-experience]');
  const driver = root.querySelector('[data-driver]');
  const stage = root.querySelector('[data-stage]');
  const art = root.querySelector('[data-art]');
  const canvas = art.querySelector('canvas');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const compactView = matchMedia('(max-width: 719px)');
  const pauseButton = root.querySelector('[data-pause]');
  const rewardToggle = root.querySelector('[data-reward-toggle]');
  const scrubber = root.querySelector('[data-scrub]');
  const announcement = root.querySelector('[data-announcement]');
  const selectors = [
    'phase-label', 'phase-title', 'phase-copy', 'available', 'reserved',
    'reward-amount', 'reward-status', 'lesson-count',
  ];
  const outputs = Object.fromEntries(selectors.map(key => [key, root.querySelectorAll(`[data-${key}]`)]));
  const buttons = [...root.querySelectorAll('[data-stage-button]')];
  const lessons = [...root.querySelectorAll('[data-lesson]')];
  const fallbackImages = [...art.querySelectorAll('[data-fallback-coin]')]
    .map(item => item instanceof HTMLImageElement ? item : item.querySelector('img'));
  let current = describe(0, rewardToggle?.checked ?? true);
  let paused = false;
  let renderer = null;
  let raf = 0;
  let lastText = '';
  let lastSeek = null;
  let error = null;
  let pose = null;
  root.dataset.render = 'pending';

  function write(key, value) {
    for (const item of outputs[key]) item.textContent = String(value);
  }

  function setValue(value, announce = false) {
    current = describe(clamp(value), rewardToggle?.checked ?? true);
    root.dataset.progress = current.progress.toFixed(4);
    if (scrubber) {
      scrubber.value = Math.round(current.progress * (Number(scrubber.max) || 1000));
      scrubber.setAttribute('aria-valuetext', `${Math.round(current.progress * 100)}%, ${current.label}`);
    }
    const key = [current.phase, current.available, current.reserved, current.lessons, current.eligible].join(':');
    if (key !== lastText) {
      root.dataset.phase = current.phase;
      root.dataset.held = String(current.held);
      root.dataset.returned = String(current.returned);
      root.dataset.confirmations = String(current.lessons);
      root.dataset.reward = String(current.reward > 0);
      root.dataset.eligible = String(current.eligible);
      write('phase-label', current.label);
      write('phase-title', current.title);
      write('phase-copy', current.copy);
      write('available', current.available);
      write('reserved', current.reserved);
      write('reward-amount', current.reward ? '+10' : '0');
      write('reward-status', current.reward ? '+10 SC earned' : current.eligible ? '10 SC if eligible' : 'No reward in this example');
      write('lesson-count', current.lessons);
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.stageButton === current.phase));
      for (const lesson of lessons) {
        const complete = current.lessons >= Number(lesson.dataset.lesson);
        lesson.dataset.complete = String(complete);
        const status = lesson.querySelector('[data-lesson-status]');
        if (status) status.textContent = complete ? 'Confirmed' : 'Pending';
      }
      lastText = key;
    }
    if (announce && announcement) announcement.textContent = `${current.label}. ${current.available} SC available, ${current.reserved} SC reserved per person.`;
    pose = concept.pose(current.progress, compactView.matches);
    if (renderer) renderer.render(pose);
    if (!renderer) {
      fallbackImages.forEach((image, i) => {
        if (!image || !pose.coins[i]) return;
        const [x, y] = pose.coins[i].rotation;
        const source = Math.cos(x) * Math.cos(y) < -.12 ? fallbackBack : fallbackFront;
        if (image.src !== source) image.src = source;
      });
    }
  }

  function scrollRange() {
    const topInset = parseFloat(getComputedStyle(stage).top) || 0;
    return {
      start: Math.round(driver.getBoundingClientRect().top + window.scrollY - topInset),
      distance: Math.max(1, driver.offsetHeight - stage.offsetHeight),
    };
  }

  function scrollYFor(progress) {
    const { start, distance } = scrollRange();
    return start + distance * clamp(progress);
  }

  function seek(progress, announce = false) {
    const normalized = clamp(progress);
    if (root.classList.contains('motion-ready')) {
      lastSeek = Math.round(scrollYFor(normalized));
      window.scrollTo({ top: lastSeek, behavior: 'instant' });
    }
    setValue(normalized, announce);
  }

  function readScroll() {
    if (paused || !root.classList.contains('motion-ready')) return;
    if (lastSeek !== null && Math.abs(window.scrollY - lastSeek) < 1) return;
    lastSeek = null;
    const { start, distance } = scrollRange();
    const next = clamp((window.scrollY - start) / distance);
    if (Math.abs(current.progress - next) > .00001) setValue(next);
  }

  function onScroll() {
    if (raf || paused || !root.classList.contains('motion-ready')) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      readScroll();
    });
  }

  function syncMotion() {
    root.classList.toggle('motion-ready', Boolean(renderer) && !motionPreference.matches);
    if (pauseButton) {
      pauseButton.hidden = motionPreference.matches || !renderer;
      pauseButton.setAttribute('aria-pressed', String(paused));
      const visibleText = pauseButton.querySelector('[data-pause-label]') || pauseButton;
      visibleText.textContent = paused ? 'Resume motion' : 'Pause motion';
    }
  }

  function setPaused(value) {
    paused = Boolean(value);
    syncMotion();
    if (!paused) readScroll();
  }

  function fail(reason) {
    error = reason;
    root.dataset.render = 'fallback';
    root.classList.remove('motion-ready');
    renderer = null;
    syncMotion();
    setValue(current.progress);
  }

  root.classList.add('concept-ready');
  for (const button of buttons) {
    button.addEventListener('click', () => seek(landmarks[button.dataset.stageButton], true));
  }
  pauseButton?.addEventListener('click', () => setPaused(!paused));
  rewardToggle?.addEventListener('change', () => setValue(current.progress, true));
  scrubber?.addEventListener('input', () => seek(Number(scrubber.value) / Number(scrubber.max)));
  scrubber?.addEventListener('change', () => setValue(current.progress, true));
  window.addEventListener('scroll', onScroll, { passive: true });
  compactView.addEventListener('change', () => setValue(current.progress));
  motionPreference.addEventListener('change', syncMotion);
  new ResizeObserver(() => {
    renderer?.resize();
    if (renderer) setValue(current.progress);
    readScroll();
  }).observe(art);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fail('WebGL context lost');
  });

  window.motionPreview = {
    id: concept.id,
    landmarks: Object.freeze({ ...landmarks }),
    seek,
    scrollYFor,
    setPaused,
    get ready() { return Boolean(renderer); },
    get error() { return error; },
    get paused() { return paused; },
    get state() { return { ...current }; },
    get pose() { return pose; },
    get rendererInfo() { return renderer?.info(); },
  };

  syncMotion();
  setValue(0);
  createCoinRenderer(canvas, art, concept.world || {}).then(result => {
    renderer = result;
    root.dataset.render = 'ready';
    syncMotion();
    renderer.resize();
    setValue(current.progress);
    readScroll();
  }).catch(fail);
}
