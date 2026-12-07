/**
 * 主卡片边缘微光（FloatingMainCard）：
 * - 只在指针靠近卡片四条边（外侧 68px ～ 内侧 52px 环带）时点亮 `1.5px` 流光描边与极轻内溢光晕；
 * - 指针进入正文阅读区（距四边 > 52px）立即熄灭，避免正文背景光斑干扰阅读；
 * - SVG 仅截取当前视口可见竖向切片（含上下各 24px 缓冲），保证万字长文滚动与追踪保持 60fps；
 * - 尊重 prefers-reduced-motion: reduce，触控指针不触发持续追踪。
 */

const OUTER_REACH = 76;
const INNER_REACH = 60;
const FILL_OUTER_REACH = 44;
const PAD = 2;
const VIEWPORT_PAD = 24;

let cards: HTMLElement[] = [];
const litCards = new Set<HTMLElement>();

let bound = false;
let pointerActive = false;
let lastX = 0;
let lastY = 0;
let rafId = 0;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function refreshTargets() {
  cards = [...document.querySelectorAll<HTMLElement>('[data-main-card-glow]')];
}

function clearCard(card: HTMLElement) {
  card.style.setProperty('--edge-rim-op', '0');
  card.style.setProperty('--edge-fill-op', '0');
  litCards.delete(card);
}

function resetLit() {
  for (const card of [...litCards]) {
    clearCard(card);
  }
}

function updateCard(card: HTMLElement, cx: number, cy: number) {
  if (document.documentElement.dataset.searchOpen) {
    if (litCards.has(card)) clearCard(card);
    return;
  }

  const rect = card.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const visTop = Math.max(-PAD, Math.floor(-rect.top) - VIEWPORT_PAD);
  const visBot = Math.min(rect.height + PAD, Math.ceil(window.innerHeight - rect.top) + VIEWPORT_PAD);
  const sliceH = Math.max(0, visBot - visTop);
  if (sliceH <= 0) {
    if (litCards.has(card)) clearCard(card);
    return;
  }

  const dxOut = Math.max(rect.left - cx, 0, cx - rect.right);
  const dyOut = Math.max(rect.top - cy, 0, cy - rect.bottom);
  const outDist = Math.hypot(dxOut, dyOut);
  const inDist = Math.min(cx - rect.left, rect.right - cx, cy - rect.top, rect.bottom - cy);

  let edgeProx = 0;
  if (outDist > 0) {
    edgeProx = outDist <= OUTER_REACH ? 1 - outDist / OUTER_REACH : 0;
  } else {
    edgeProx = inDist <= INNER_REACH ? Math.pow(Math.max(0, 1 - inDist / INNER_REACH), 1.15) : 0;
  }

  if (edgeProx <= 0.001) {
    if (litCards.has(card)) clearCard(card);
    return;
  }

  const svg = card.querySelector<SVGSVGElement>('[data-card-edge]');
  const fillRect = card.querySelector<SVGRectElement>('[data-edge-rect-fill]');
  const rimRect = card.querySelector<SVGRectElement>('[data-edge-rect-rim]');
  const fillGrad = card.querySelector<SVGRadialGradientElement>('[data-edge-grad-fill]');
  const rimGrad = card.querySelector<SVGRadialGradientElement>('[data-edge-grad-rim]');
  if (!svg || !fillRect || !rimRect || !fillGrad || !rimGrad) return;

  const radius = Number.parseFloat(getComputedStyle(card).borderTopLeftRadius) || 22;
  const svgW = rect.width + PAD * 2;
  svg.style.top = `${visTop}px`;
  svg.style.left = `${-PAD}px`;
  svg.style.width = `${svgW}px`;
  svg.style.height = `${sliceH}px`;
  svg.setAttribute('width', svgW.toFixed(2));
  svg.setAttribute('height', sliceH.toFixed(2));
  svg.setAttribute('viewBox', `0 0 ${svgW.toFixed(2)} ${sliceH.toFixed(2)}`);

  fillRect.setAttribute('x', String(PAD));
  fillRect.setAttribute('y', String(-visTop));
  fillRect.setAttribute('width', rect.width.toFixed(2));
  fillRect.setAttribute('height', rect.height.toFixed(2));
  fillRect.setAttribute('rx', String(radius));
  fillRect.setAttribute('ry', String(radius));

  rimRect.setAttribute('x', String(PAD - 0.5));
  rimRect.setAttribute('y', String(-visTop - 0.5));
  rimRect.setAttribute('width', (rect.width + 1).toFixed(2));
  rimRect.setAttribute('height', (rect.height + 1).toFixed(2));
  rimRect.setAttribute('rx', String(radius + 0.5));
  rimRect.setAttribute('ry', String(radius + 0.5));

  const gx = (cx - rect.left + PAD).toFixed(1);
  const gy = (cy - rect.top - visTop).toFixed(1);
  fillGrad.setAttribute('cx', gx);
  fillGrad.setAttribute('cy', gy);
  rimGrad.setAttribute('cx', gx);
  rimGrad.setAttribute('cy', gy);

  const rimOp = edgeProx;
  const fillFactor = outDist === 0 ? 1 : Math.max(0, 1 - outDist / FILL_OUTER_REACH);
  const fillOp = edgeProx * fillFactor;
  card.style.setProperty('--edge-rim-op', rimOp.toFixed(3));
  card.style.setProperty('--edge-fill-op', fillOp.toFixed(3));
  litCards.add(card);
}

function flushFrame() {
  rafId = 0;
  if (!pointerActive || reduceMotion.matches) return;
  for (const card of cards) updateCard(card, lastX, lastY);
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
  window.addEventListener('resize', scheduleUpdate, { passive: true });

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

export function initMainCardEdge() {
  refreshTargets();
  bindGlobal();
}

initMainCardEdge();
