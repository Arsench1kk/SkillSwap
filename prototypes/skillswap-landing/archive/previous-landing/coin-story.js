import { coinOrbit, coinPose } from './coin-story-parameters.js';

const chapter = document.querySelector('#coin-chapter');
const figure = chapter.querySelector('.coin-figure');
const art = chapter.querySelector('.coin-art');
const beats = [...chapter.querySelectorAll('[data-coin-beat]')];
const coins = [...chapter.querySelectorAll('[data-coin-owner]')];
const rewards = [...chapter.querySelectorAll('.coin-reward')];
const control = chapter.querySelector('.coin-motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const room = matchMedia('(min-height: 560px)');
const narrow = matchMedia('(max-width: 719px)');
const copy = window.SkillSwapLandingContent;
let frame = 0;
let visible = false;
let paused = false;
let lastPhase;

function progressAt(trigger) {
  const points = beats.map(beat => {
    const bounds = beat.getBoundingClientRect();
    return bounds.top + bounds.height * .5;
  });
  points.unshift(points[0] - coinOrbit.leadInPx);
  for (let i = 1; i < points.length; i++) {
    if (trigger < points[i]) {
      const portion = (trigger - points[i - 1]) / (points[i] - points[i - 1]);
      return i - 1 + Math.max(0, portion);
    }
  }
  return beats.length;
}

function render(progress) {
  const width = art.clientWidth;
  const height = art.clientHeight;
  for (const [owner, coin] of coins.entries()) {
    const { x, y, turn, reward } = coinPose(progress, owner);
    coin.style.setProperty('--coin-x', `${x * width}px`);
    coin.style.setProperty('--coin-y', `${y * height}px`);
    coin.style.setProperty('--coin-turn', `${turn}deg`);
    rewards[owner].hidden = reward === 0;
    rewards[owner].style.opacity = String(reward);
    rewards[owner].style.setProperty('--reward-rise', `${8 * (1 - reward)}px`);
  }
  chapter.dataset.coinProgress = progress.toFixed(3);
  const phase = Math.floor(progress + .02);
  if (chapter.classList.contains('coin-motion-ready') && phase !== lastPhase) {
    lastPhase = phase;
    const state = phase >= 3 ? 'returned' : phase === 2 ? 'lessons' : 'reserved';
    chapter.dispatchEvent(new CustomEvent('coinchapter:state', { detail: { state, reward: phase === 4 } }));
  }
}

function queue() {
  if (paused || !visible || !chapter.classList.contains('coin-motion-ready') || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const trigger = narrow.matches ? Math.min(innerHeight * .65, figure.offsetHeight + 80) : innerHeight * .55;
    render(progressAt(trigger));
  });
}

function syncMode() {
  const enabled = !reduced.matches && room.matches;
  chapter.classList.toggle('coin-motion-ready', enabled);
  control.hidden = !enabled;
  if (!enabled) render(1);
  else queue();
}

function setPaused() {
  paused = !paused;
  control.setAttribute('aria-pressed', String(paused));
  control.setAttribute('aria-label', paused ? copy.coinPlay : copy.coinPause);
  control.firstElementChild.textContent = paused ? '▷' : 'Ⅱ';
  if (paused) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else queue();
}

control.addEventListener('click', setPaused);
reduced.addEventListener('change', syncMode);
room.addEventListener('change', syncMode);
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', () => {
  if (paused || !chapter.classList.contains('coin-motion-ready')) {
    render(Number(chapter.dataset.coinProgress || 1));
  }
  queue();
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  queue();
}, { rootMargin: '120px' }).observe(chapter);
syncMode();
