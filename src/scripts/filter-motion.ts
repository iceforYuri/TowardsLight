/**
 * 筛选与数值切换的共享动效工具：
 * 1. crossfadeSlot: 双缓冲重叠文本/内容淡入淡出，消除瞬切跳变与残影堆积；
 * 2. runFadeThroughFilter: Material Design 3 Fade-Through + 容器平滑缓高，
 *    支持高速连续打断，并在 View Transition 切页前自动复位锁高。
 */
import { initGlowAura } from './glow-aura';

export interface CrossfadeOptions {
  html?: string | null;
}

export interface FadeThroughFilterConfig {
  wrap: HTMLElement | null;
  sheet: HTMLElement | null;
  blocks: HTMLElement[];
  subWraps?: HTMLElement[];
  shouldShowBlock: (el: HTMLElement) => boolean;
  shouldShowSub?: (el: HTMLElement) => boolean;
  onSettled?: () => void;
}

interface WrapState {
  gen: number;
  anims: Animation[];
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const liveSlotAnims = new WeakMap<HTMLElement, Animation>();
const wrapStates = new WeakMap<HTMLElement, WrapState>();
const activeWraps = new Set<HTMLElement>();

function getWrapState(wrap: HTMLElement): WrapState {
  let state = wrapStates.get(wrap);
  if (!state) {
    state = { gen: 0, anims: [] };
    wrapStates.set(wrap, state);
  }
  return state;
}

function cancelAnims(anims: Animation[]) {
  for (const anim of anims) {
    try {
      anim.cancel();
    } catch {
      /* 节点已脱离文档时忽略 */
    }
  }
  anims.length = 0;
}

function unlockWrap(wrap: HTMLElement) {
  wrap.style.height = '';
  wrap.style.overflow = '';
  activeWraps.delete(wrap);
}

/** 清理全部进行中的筛选动画与容器高度锁，供路由切换前调用 */
export function resetFilterMotion() {
  for (const wrap of [...activeWraps]) {
    const state = wrapStates.get(wrap);
    if (state) {
      state.gen += 1;
      cancelAnims(state.anims);
    }
    unlockWrap(wrap);
  }
}

document.addEventListener('astro:before-swap', resetFilterMotion);

/**
 * 在 .fade-slot 容器内以双缓冲重影叠化替换 .fade-live 的内容。
 * 连续快速触发时会清除旧重影并中断前一次入场动画。
 */
export function crossfadeSlot(
  slotEl: HTMLElement | null,
  nextText: string,
  opts: CrossfadeOptions = {},
): void {
  if (!slotEl) return;
  if (slotEl.dataset.currentText === nextText) return;
  slotEl.dataset.currentText = nextText;

  const { html = null } = opts;
  const live = slotEl.querySelector<HTMLElement>('.fade-live');
  if (!live) {
    if (html !== null) slotEl.innerHTML = html;
    else slotEl.textContent = nextText;
    return;
  }

  slotEl.querySelectorAll('.fade-ghost').forEach((g) => g.remove());
  const prevAnim = liveSlotAnims.get(live);
  if (prevAnim) {
    try {
      prevAnim.cancel();
    } catch {
      /* noop */
    }
    liveSlotAnims.delete(live);
  }

  if (reduceMotion.matches || typeof live.animate !== 'function') {
    if (html !== null) live.innerHTML = html;
    else live.textContent = nextText;
    return;
  }

  const ghost = live.cloneNode(true) as HTMLElement;
  ghost.className = 'fade-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  ghost.querySelectorAll('[data-tag-status], [data-tag-scale]').forEach((node) => {
    node.removeAttribute('data-tag-status');
    node.removeAttribute('data-tag-scale');
  });
  slotEl.appendChild(ghost);

  if (html !== null) live.innerHTML = html;
  else live.textContent = nextText;

  const ghostAnim = ghost.animate(
    [
      { opacity: 1, transform: 'translateY(0px)', filter: 'blur(0px)' },
      { opacity: 0, transform: 'translateY(-4px)', filter: 'blur(1.5px)' },
    ],
    { duration: 135, easing: 'cubic-bezier(0.3, 0, 1, 1)', fill: 'forwards' },
  );
  ghostAnim.finished.catch(() => {}).finally(() => ghost.remove());

  const enterAnim = live.animate(
    [
      { opacity: 0, transform: 'translateY(5px)', filter: 'blur(1.5px)' },
      { opacity: 1, transform: 'translateY(0px)', filter: 'blur(0px)' },
    ],
    { duration: 210, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' },
  );
  liveSlotAnims.set(live, enterAnim);
  enterAnim.finished.catch(() => {}).finally(() => {
    if (liveSlotAnims.get(live) === enterAnim) liveSlotAnims.delete(live);
  });
}

/**
 * Material Design 3 淡透缓高筛选：
 * 120ms 整片淡出 → 不可见时更新显示集合并测算目标高度 → 270ms 缓高 + 230ms 柔和淡入 → 解锁高宽并刷新追光节点。
 */
export async function runFadeThroughFilter(cfg: FadeThroughFilterConfig): Promise<void> {
  const {
    wrap,
    sheet,
    blocks,
    subWraps = [],
    shouldShowBlock,
    shouldShowSub = () => true,
    onSettled,
  } = cfg;
  if (!wrap || !sheet) return;

  const state = getWrapState(wrap);
  const gen = ++state.gen;

  const applySync = () => {
    for (const block of blocks) {
      block.classList.toggle('is-filtered-out', !shouldShowBlock(block));
    }
    for (const sub of subWraps) {
      sub.classList.toggle('is-filtered-out', !shouldShowSub(sub));
    }
    initGlowAura();
  };

  if (
    reduceMotion.matches ||
    typeof wrap.animate !== 'function' ||
    typeof sheet.animate !== 'function'
  ) {
    cancelAnims(state.anims);
    unlockWrap(wrap);
    applySync();
    onSettled?.();
    return;
  }

  const startH = wrap.getBoundingClientRect().height;
  const startOp = Number(getComputedStyle(sheet).opacity);
  cancelAnims(state.anims);
  activeWraps.add(wrap);
  wrap.style.height = `${startH.toFixed(1)}px`;
  wrap.style.overflow = 'hidden';

  const exitAnim = sheet.animate(
    [
      { opacity: Number.isNaN(startOp) ? 1 : startOp, transform: 'translateY(0px)' },
      { opacity: 0, transform: 'translateY(5px)' },
    ],
    { duration: 120, easing: 'cubic-bezier(0.3, 0, 1, 1)', fill: 'forwards' },
  );
  state.anims.push(exitAnim);

  await exitAnim.finished.catch(() => {});
  if (state.gen !== gen || !wrap.isConnected) return;

  applySync();
  wrap.style.height = 'auto';
  const endH = wrap.getBoundingClientRect().height;
  wrap.style.height = `${startH.toFixed(1)}px`;
  void wrap.offsetHeight;

  const heightAnim = wrap.animate(
    [{ height: `${startH.toFixed(1)}px` }, { height: `${endH.toFixed(1)}px` }],
    { duration: 270, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' },
  );

  try {
    exitAnim.cancel();
  } catch {
    /* noop */
  }
  const enterAnim = sheet.animate(
    [
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'translateY(0px)' },
    ],
    { duration: 230, delay: 20, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'both' },
  );
  state.anims = [heightAnim, enterAnim];

  await Promise.allSettled([heightAnim.finished, enterAnim.finished]);
  if (state.gen !== gen || !wrap.isConnected) return;

  cancelAnims(state.anims);
  unlockWrap(wrap);
  initGlowAura();
  onSettled?.();
}
