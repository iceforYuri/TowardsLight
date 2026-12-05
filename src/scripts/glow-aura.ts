/**
 * 追光色块与局部流光边:
 * 为 [data-glow="card"] (邻近感应 64px)、[data-glow="chip"] (邻近感应 44px) 与
 * [data-glow="row"] (邻近感应 32px) 按指针坐标实时写入 --mx / --my / --prox,
 * 仅更新感应半径内的节点与刚离开半径的节点。
 * 尊重 prefers-reduced-motion: reduce,触控指针不触发持续追踪。
 */

const CARD_REACH = 64;
const CHIP_REACH = 44;
const ROW_REACH = 32;

let cards: HTMLElement[] = [];
let chips: HTMLElement[] = [];
let rows: HTMLElement[] = [];
const litNodes = new Set<HTMLElement>();

let bound = false;
let pointerActive = false;
let lastX = 0;
let lastY = 0;
let rafId = 0;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function refreshTargets() {
  cards = [...document.querySelectorAll<HTMLElement>('[data-glow="card"]')];
  chips = [...document.querySelectorAll<HTMLElement>('[data-glow="chip"]')];
  rows = [...document.querySelectorAll<HTMLElement>('[data-glow="row"]')];
}

function resetLit() {
  for (const el of litNodes) {
    el.style.setProperty('--prox', '0');
  }
  litNodes.clear();
}

function updateNode(el: HTMLElement, cx: number, cy: number, reach: number) {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const dx = Math.max(rect.left - cx, 0, cx - rect.right);
  const dy = Math.max(rect.top - cy, 0, cy - rect.bottom);
  const dist = Math.hypot(dx, dy);

  if (dist <= reach) {
    el.style.setProperty('--mx', `${(cx - rect.left).toFixed(1)}px`);
    el.style.setProperty('--my', `${(cy - rect.top).toFixed(1)}px`);
    el.style.setProperty('--prox', (1 - dist / reach).toFixed(3));
    litNodes.add(el);
  } else if (litNodes.has(el)) {
    el.style.setProperty('--prox', '0');
    litNodes.delete(el);
  }
}

function flushFrame() {
  rafId = 0;
  if (!pointerActive || reduceMotion.matches) return;
  for (const card of cards) updateNode(card, lastX, lastY, CARD_REACH);
  for (const chip of chips) updateNode(chip, lastX, lastY, CHIP_REACH);
  for (const row of rows) updateNode(row, lastX, lastY, ROW_REACH);
}

function scheduleUpdate() {
  if (!pointerActive || reduceMotion.matches || rafId) return;
  rafId = requestAnimationFrame(flushFrame);
}

function bindGlobal() {
  if (bound) return;
  bound = true;

  document.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (e.pointerType === 'touch' || reduceMotion.matches) return;
      pointerActive = true;
      lastX = e.clientX;
      lastY = e.clientY;
      scheduleUpdate();
    },
    { passive: true },
  );

  window.addEventListener('scroll', scheduleUpdate, { passive: true });

  const clearPointer = () => {
    pointerActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    resetLit();
  };

  document.documentElement.addEventListener('pointerleave', clearPointer);
  window.addEventListener('blur', clearPointer);
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) clearPointer();
  });

  document.addEventListener('astro:before-swap', () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    resetLit();
  });

  document.addEventListener('astro:page-load', () => {
    refreshTargets();
    if (pointerActive && !reduceMotion.matches) scheduleUpdate();
  });
}

export function initGlowAura() {
  refreshTargets();
  bindGlobal();
}

initGlowAura();
