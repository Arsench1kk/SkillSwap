/* Local illustrative interaction. No requests, account writes or wallet transactions. */
(() => {
  const copy = window.SkillSwapLandingContent;
  if (!copy) return;
  document.querySelectorAll('[data-copy]').forEach(element => {
    const value = copy[element.dataset.copy];
    if (typeof value === 'string') element.textContent = value;
  });
  const controls = document.querySelector('.coin-controls');
  const chapter = document.querySelector('#coin-chapter');
  const announcement = document.querySelector('#coin-announcement');
  const lanes = document.querySelector('.balance-lanes');
  if (!controls || !lanes) return;
  const stages = {
    reserved: { title: 'coinReservedTitle', text: 'coinReservedText', available: 200, reserved: 100 },
    lessons: { title: 'coinLessonsTitle', text: 'coinLessonsText', available: 200, reserved: 100 },
    returned: { title: 'coinReturnedTitle', text: 'coinReturnedText', available: 300, reserved: 0 },
  };
  function display(key, { reward = key === 'returned', announce = false } = {}) {
    const state = stages[key];
    if (!state) return;
    controls.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.coinState === key)));
    document.querySelector('#coin-stage-title').textContent = copy[state.title];
    document.querySelector('#coin-stage-text').textContent = copy[state.text];
    lanes.dataset.displayState = key;
    lanes.querySelectorAll('[data-available]').forEach(value => { value.firstChild.textContent = String(state.available); });
    lanes.querySelectorAll('[data-reserved]').forEach(value => { value.firstChild.textContent = String(state.reserved); });
    lanes.querySelectorAll('.balance-return').forEach(value => { value.hidden = key !== 'returned'; });
    lanes.querySelectorAll('.reward-line').forEach(value => { value.hidden = !reward; });
    if (announce) announcement.textContent = `${copy[state.title]} ${copy[state.text]}`;
  }
  chapter.addEventListener('coinchapter:state', ({ detail }) => display(detail.state, { reward: detail.reward }));
  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-coin-state]');
    if (button) display(button.dataset.coinState, { announce: true });
  });
  controls.hidden = false;
  window.skillSwapLanding = { coinState: display, illustrative: true };
})();
