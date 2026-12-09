const pageExit = { duration: 245, easing: 'cubic-bezier(.4,.1,.64,1)', fill: 'both' };
const pageEnter = { duration: 340, easing: 'cubic-bezier(.18,.72,.28,1)', fill: 'both' };
const fullPage = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
const numberTiming = { duration: 320, easing: 'cubic-bezier(.25,.68,.25,1)', fill: 'both' };
const visibleFace = { opacity: 1, transform: 'none', clipPath: 'inset(0)' };

// Preserve the current pose on interruption. Previously outgoing layers fade
// once on a shorter timer so fast scrubbing keeps chapter text legible.
function createTurn(face, makeGhost) {
  const ghosts = new Map();
  const interrupted = new WeakSet();
  let active;

  function retire(ghost, end, timing, duration) {
    const { opacity, transform, clipPath } = getComputedStyle(ghost);
    ghosts.get(ghost)?.cancel();
    const animation = ghost.animate([{ opacity, transform, clipPath }, end], {
      ...timing, duration,
    });
    ghosts.set(ghost, animation);
    animation.onfinish = () => {
      if (ghosts.get(ghost) !== animation) return;
      ghost.remove();
      ghosts.delete(ghost);
    };
  }

  function clear() {
    active?.cancel();
    active = undefined;
    for (const [ghost, animation] of ghosts) {
      animation.cancel();
      ghost.remove();
    }
    ghosts.clear();
  }

  function change(write, animate, keyframes, timing) {
    if (!animate || typeof face.animate !== 'function') {
      clear();
      write();
      return;
    }

    for (const ghost of ghosts.keys()) {
      if (interrupted.has(ghost)) continue;
      interrupted.add(ghost);
      retire(ghost, keyframes.exit, timing, 105);
    }
    const computed = getComputedStyle(face);
    if (Number(computed.opacity) > .025) {
      const ghost = makeGhost();
      Object.assign(ghost.style, {
        opacity: computed.opacity,
        transform: computed.transform,
        clipPath: computed.clipPath,
      });
      face.after(ghost);
      retire(ghost, keyframes.exit, timing, timing.duration * .81);
    }
    active?.cancel();
    write();
    active = face.animate([keyframes.enter, visibleFace], timing);
    const animation = active;
    animation.onfinish = () => {
      if (active !== animation) return;
      animation.cancel();
      active = undefined;
    };
  }

  return { change, clear };
}

// On forward turns the mask closes toward the top and opens from it.
// Backward turns mirror the hinge. Both polygons retain the same four points
// so a turn can continue from the browser's interpolated mask on interruption.
function pageMask(forward, left, right) {
  return forward
    ? `polygon(0% 0%, 100% 0%, 100% ${right}%, 0% ${left}%)`
    : `polygon(0% ${100 - left}%, 100% ${100 - right}%, 100% 100%, 0% 100%)`;
}

export function createPageTurn(deck) {
  const page = deck.querySelector('[data-page]');
  const label = page.querySelector('[data-phase-label]');
  const title = page.querySelector('[data-phase-title]');
  const description = page.querySelector('[data-phase-copy]');
  const fold = document.createElement('span');
  fold.className = 'cot-page-fold';
  fold.setAttribute('aria-hidden', 'true');
  deck.append(fold);
  let outgoing = null;
  let incoming = null;
  let line = null;
  let ghost = null;
  let pendingForward = true;

  function makeGhost() {
    const layer = page.cloneNode(true);
    layer.classList.add('cot-page-ghost');
    layer.removeAttribute('data-page');
    for (const item of [layer, ...layer.querySelectorAll('*')]) {
      for (const attribute of ['id', 'data-phase-label', 'data-phase-title', 'data-phase-copy']) {
        item.removeAttribute(attribute);
      }
    }
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    return layer;
  }

  function clear() {
    outgoing?.cancel();
    incoming?.cancel();
    line?.cancel();
    ghost?.remove();
    outgoing = incoming = line = ghost = null;
    page.style.removeProperty('opacity');
  }

  function crease(forward, opening, height, timing) {
    line?.cancel();
    const edge = forward ? 0 : height;
    const inside = forward ? height * (opening ? .88 : .92) : height * (opening ? .12 : .08);
    const foldPoint = (y, angle, opacity) => ({ transform: `translateY(${y}px) rotate(${angle}deg)`, opacity });
    const angle = forward ? -1.6 : 1.6;
    line = fold.animate(opening
      ? [foldPoint(edge, angle, 0), { ...foldPoint((edge + inside) * .5, angle, .44), offset: .38 }, foldPoint(inside, 0, 0)]
      : [foldPoint(inside, angle, 0), { ...foldPoint((edge + inside) * .5, angle, .50), offset: .68 }, foldPoint(edge, angle, 0)],
    timing);
  }

  function enter(forward) {
    ghost.remove();
    ghost = outgoing = null;
    const sign = forward ? 1 : -1;
    page.style.removeProperty('opacity');
    incoming = page.animate([
      { clipPath: pageMask(forward, 0, 0), transform: `perspective(740px) translateY(${sign * -11}px) rotateX(${sign * -18}deg)` },
      { offset: .52, clipPath: pageMask(forward, 69, 57), transform: `perspective(740px) rotateX(${sign * -7}deg)` },
      { clipPath: fullPage, transform: 'none' },
    ], pageEnter);
    const animation = incoming;
    crease(forward, true, page.offsetHeight, pageEnter);
    animation.onfinish = () => {
      if (incoming !== animation) return;
      animation.cancel();
      incoming = null;
    };
  }

  function update(next, direction, animate) {
    const write = () => {
      label.textContent = next.label;
      title.textContent = next.title;
      description.textContent = next.copy;
    };
    if (!animate || typeof page.animate !== 'function') {
      clear();
      write();
      return;
    }

    // Keep a single outgoing face. Scrubbing while it closes only replaces
    // the pending chapter; the hidden live page always has the current copy.
    pendingForward = direction >= 0;
    if (outgoing) {
      write();
      return;
    }

    const forward = pendingForward;
    const computed = getComputedStyle(page);
    const initial = {
      clipPath: computed.clipPath === 'none' ? fullPage : computed.clipPath,
      transform: computed.transform,
    };
    const inFlight = Boolean(incoming);
    const height = page.offsetHeight;
    ghost = makeGhost();
    page.after(ghost);
    incoming?.cancel();
    incoming = null;
    page.style.opacity = '0';
    write();

    const sign = forward ? 1 : -1;
    const folded = {
      clipPath: pageMask(forward, 0, 0),
      transform: `perspective(740px) translateY(${sign * -12}px) rotateX(${sign * 21}deg)`,
    };
    const frames = inFlight ? [initial, folded] : [
      initial,
      { offset: .57, clipPath: pageMask(forward, 53, 39), transform: `perspective(740px) rotateX(${sign * 12}deg)` },
      folded,
    ];
    outgoing = ghost.animate(frames, pageExit);
    crease(forward, false, height, pageExit);
    const animation = outgoing;
    animation.onfinish = () => {
      if (outgoing === animation) enter(pendingForward);
    };
  }

  return { update, clear };
}

export function createNumberRoll(slot) {
  const number = document.createElement('span');
  number.textContent = slot.textContent;
  number.className = 'cot-roll-value';
  slot.replaceChildren(number);
  slot.style.position = 'relative';

  const turn = createTurn(number, () => {
    const ghost = document.createElement('span');
    ghost.className = 'cot-roll-ghost';
    ghost.dataset.number = number.textContent;
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    return ghost;
  });

  function update(value, animate) {
    const next = String(value);
    const previous = number.textContent;
    if (next === previous) return;
    const higher = Number(next) >= Number(previous);
    turn.change(() => { number.textContent = next; }, animate, {
      enter: { opacity: .14, transform: `translateY(${higher ? 55 : -55}%)` },
      exit: { opacity: 0, transform: `translateY(${higher ? -55 : 55}%)` },
    }, numberTiming);
  }

  return { update, clear: turn.clear };
}
