import { createNumberRoll, createPageTurn } from './transitions.js';

const fallbackFront = new URL('../assets/coins/a-front.webp', import.meta.url).href;
const fallbackBack = new URL('../assets/coins/a-back.webp', import.meta.url).href;
const landmarks = Object.freeze({
  available: 0, promise: .28, first: .48, both: .61, return: .86, reward: 1,
});

const copyText = window.SkillSwapLandingContent;
const pages = copyText?.pages ?? {
  available: [
    'Chapter 01 / The exchange', 'Knowledge goes both ways.',
    'Arsen and Aisha each begin with 300 SC. Their guarantees stay with them until both agree.',
  ],
  promise: [
    'Chapter 02 / In reserve', 'A promise, made together.',
    'After both agree, each sets aside 100 SC. Their guarantees remain their own.',
  ],
  first: [
    'Chapter 03 / One confirmation', 'One lesson closer.',
    'The first lesson is confirmed. Both 100 SC guarantees stay in reserve until the second.',
  ],
  both: [
    'Chapter 04 / Both confirmed', 'The circle is complete.',
    'Both lessons are confirmed. Each person is ready to receive their own 100 SC back.',
  ],
  returned: [
    'Chapter 05 / The return', 'Trust comes full circle.',
    'Each receives their own 100 SC back. Both have 300 SC available again.',
  ],
  rewarded: [
    'Chapter 05 / Separate reward', 'A reward of its own.',
    'Eligible participants earn 10 SC separately. Here the reward takes each balance to 310 SC.',
  ],
  unrewarded: [
    'Chapter 05 / Return only', 'Trust comes full circle.',
    'Both guarantees are back. Without the optional reward, each finishes with 300 SC.',
  ],
};

const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

function describe(progress, eligible) {
  const lessons = progress >= .58 ? 2 : progress >= .46 ? 1 : 0;
  const held = progress >= .12 && progress < .84;
  const returned = progress >= .84;
  const reward = eligible && progress >= .94 ? 10 : 0;
  const phase = progress < .12 ? 'available'
    : progress < .46 ? 'promise'
      : progress < .58 ? 'first'
        : progress < .65 ? 'both'
          : progress < .90 ? 'return' : 'reward';
  let chapter = phase;
  if (phase === 'return') chapter = returned ? 'returned' : 'both';
  if (phase === 'reward') chapter = reward ? 'rewarded' : eligible ? 'returned' : 'unrewarded';
  const [label, title, copy] = pages[chapter];
  return {
    progress, phase, chapter, lessons, held, returned, reward, eligible,
    available: (held ? 200 : 300) + reward,
    reserved: held ? 100 : 0,
    label, title, copy,
  };
}

export function mountCircleTrust(concept) {
  const root = document.querySelector('[data-circle-trust]');
  if (!root) return;
  const driver = root.querySelector('[data-driver]');
  const stage = root.querySelector('[data-stage]');
  const art = root.querySelector('[data-art]');
  const canvas = art.querySelector('canvas');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const compactView = matchMedia('(max-width: 719px)');
  const pauseButton = root.querySelector('[data-pause]');
  const rewardToggle = root.querySelector('[data-reward-toggle]');
  const announcement = root.querySelector('[data-announcement]');
  const buttons = [...root.querySelectorAll('[data-stage-button]')];
  const lessons = [...root.querySelectorAll('[data-lesson]')];
  const fallbackImages = [...art.querySelectorAll('img[data-fallback-coin]')];
  const page = createPageTurn(root.querySelector('[data-page-deck]'));
  const numberFields = {
    available: 'available', reserved: 'reserved', reward: 'reward-amount',
  };
  const numbers = Object.entries(numberFields).map(([key, field]) => ({
    key, rolls: [...root.querySelectorAll(`[data-${field}]`)].map(createNumberRoll),
  }));
  let current = describe(0, rewardToggle?.checked ?? true);
  let paused = false;
  let inView = false;
  let renderer = null;
  let raf = 0;
  let lastSeek = null;
  let lastText = '';
  let lastChapter = '';
  let error = null;
  let pose = null;
  root.dataset.render = 'pending';

  function render(force) {
    if (renderer && (inView || force)) {
      renderer.render(pose);
    } else if (!renderer) {
      fallbackImages.forEach((image, index) => {
        const [x, y] = pose.coins[index].rotation;
        const source = Math.cos(x) * Math.cos(y) < -.12 ? fallbackBack : fallbackFront;
        if (image.src !== source) image.src = source;
      });
    }
  }

  function setValue(value, { announce = false, animate = true, force = false } = {}) {
    const previous = current;
    current = describe(clamp(value), rewardToggle?.checked ?? true);
    root.dataset.progress = current.progress.toFixed(4);
    const useMotion = Boolean(renderer && inView && animate && !motionPreference.matches && !paused);
    const key = [current.phase, current.chapter, current.available, current.reserved, current.lessons, current.eligible].join(':');
    if (key !== lastText) {
      root.dataset.phase = current.phase;
      root.dataset.held = String(current.held);
      root.dataset.returned = String(current.returned);
      root.dataset.confirmations = String(current.lessons);
      root.dataset.reward = String(current.reward > 0);
      root.dataset.eligible = String(current.eligible);
      if (current.chapter !== lastChapter) {
        page.update(current, current.progress - previous.progress, useMotion);
        lastChapter = current.chapter;
      }
      for (const { key: amount, rolls } of numbers) {
        const reward = amount === 'reward' && current.reward > 0;
        const text = reward ? `+${current.reward}` : String(current[amount]);
        for (const roll of rolls) roll.update(text, useMotion && amount !== 'reward');
      }
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.stageButton === current.phase));
      for (const lesson of lessons) {
        const complete = current.lessons >= Number(lesson.dataset.lesson);
        lesson.dataset.complete = String(complete);
        const status = lesson.querySelector('[data-lesson-status]');
        if (status) status.textContent = complete ? copyText?.coinConfirmed ?? 'Confirmed' : copyText?.coinPending ?? 'Pending';
      }
      lastText = key;
    }
    if (announce && announcement) {
      const amounts = (copyText?.coinAnnounce ?? '{available} SC available and {reserved} SC reserved per person.')
        .replace('{available}', String(current.available))
        .replace('{reserved}', String(current.reserved));
      announcement.textContent = `${current.label}. ${amounts}`;
    }
    pose = concept.pose(current.progress, compactView.matches);
    render(force);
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
    setValue(normalized, { announce, force: true });
  }

  function readScroll(animate = true) {
    if (paused || !root.classList.contains('motion-ready')) return;
    if (lastSeek !== null && Math.abs(window.scrollY - lastSeek) < 1) return;
    lastSeek = null;
    const { start, distance } = scrollRange();
    const next = clamp((window.scrollY - start) / distance);
    if (Math.abs(current.progress - next) > .00001) setValue(next, { animate });
  }

  function onScroll() {
    if (raf || paused || !root.classList.contains('motion-ready')) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      readScroll();
    });
  }

  function syncMotion() {
    const enabled = Boolean(renderer) && !motionPreference.matches;
    root.classList.toggle('motion-ready', enabled);
    if (!enabled || paused) {
      page.clear();
      for (const { rolls } of numbers) for (const roll of rolls) roll.clear();
    }
    if (pauseButton) {
      pauseButton.hidden = !enabled;
      pauseButton.setAttribute('aria-pressed', String(paused));
      const visibleText = pauseButton.querySelector('[data-pause-label]') || pauseButton;
      visibleText.textContent = paused ? copyText?.coinResume ?? 'Resume' : copyText?.coinPause ?? 'Pause';
    }
  }

  function setPaused(value) {
    paused = Boolean(value);
    syncMotion();
    if (!paused) readScroll(false);
  }

  function fail(reason) {
    error = reason;
    root.dataset.render = 'fallback';
    renderer = null;
    syncMotion();
    setValue(current.progress, { animate: false });
  }

  root.classList.add('cot-enhanced');
  for (const button of buttons) {
    button.addEventListener('click', () => seek(landmarks[button.dataset.stageButton], true));
  }
  pauseButton?.addEventListener('click', () => setPaused(!paused));
  rewardToggle?.addEventListener('change', () => setValue(current.progress, { announce: true }));
  window.addEventListener('scroll', onScroll, { passive: true });
  compactView.addEventListener('change', () => setValue(current.progress, { animate: false }));
  motionPreference.addEventListener('change', () => {
    syncMotion();
    readScroll(false);
  });
  new ResizeObserver(() => {
    renderer?.resize();
    readScroll(false);
    if (inView) render(true);
  }).observe(art);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fail('WebGL context lost');
  });

  window.circleTrust = {
    landmarks, seek, scrollYFor, setPaused,
    get ready() { return Boolean(renderer); },
    get error() { return error; },
    get paused() { return paused; },
    get state() { return { ...current }; },
    get pose() { return pose; },
    get rendererInfo() { return renderer?.info(); },
  };

  syncMotion();
  setValue(0, { animate: false });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) {
      readScroll(false);
      render(true);
    }
  }).observe(driver);

  const nearby = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    nearby.disconnect();
    try {
      const { createCoinRenderer } = await import('./renderer.js');
      renderer = await createCoinRenderer(canvas, art, concept.world || {});
      root.dataset.render = 'ready';
      syncMotion();
      renderer.resize();
      readScroll(false);
      setValue(current.progress, { animate: false, force: true });
    } catch (reason) {
      fail(reason);
    }
  }, { rootMargin: '350px' });
  nearby.observe(driver);
}
