/**
 * 交互 HTML Demo 客户端桥接与沙箱控制器（方案 A · 纯预览）：
 *
 * - 通过 IntersectionObserver 懒挂载 srcdoc（严格 sandbox="allow-scripts allow-forms allow-modals"，无 allow-same-origin）
 * - 为内联片段与完整 HTML 文档注入博客明暗主题 CSS 变量（--blog-*）与 TL Demo Kit 样式底座（demo-kit.css）
 * - 自动同步所有 range 滑块的左侧填充进度（--tl-range-pct）
 * - 监听子 iframe 的 postMessage，校验 e.source === frame.contentWindow 后自适应高度
 * - 监听 html[data-theme] 变化，向已挂载的普通与全屏 Demo 实时广播主题更新
 * - 支持一键重置，以及派发 lightbox:open-html-demo 事件打开全屏预览
 */
import demoKitCss from '../styles/demo-kit.css?raw';

export type DemoTheme = 'light' | 'dark';

interface DemoTokens {
  bg: string;
  card: string;
  surface: string;
  surfaceRaised: string;
  well: string;
  text: string;
  muted: string;
  border: string;
  hairline: string;
  inkRing: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  contrast: string;
  contrastSoft: string;
  steel: string;
  steelSoft: string;
}

const DEMO_TOKENS: Record<DemoTheme, DemoTokens> = {
  light: {
    bg: '#f4f5f1',
    card: '#fdfdfa',
    surface: '#ffffff',
    surfaceRaised: '#fafaf7',
    well: '#f0f1eb',
    text: '#1b1d1a',
    muted: '#6b6f67',
    border: '#e4e6de',
    hairline: 'rgb(27 29 26 / 0.09)',
    inkRing: 'rgb(27 29 26 / 0.08)',
    accent: '#bc6353',
    accentSoft: 'rgba(188, 99, 83, 0.1)',
    accentText: '#a4532f',
    contrast: '#52766f',
    contrastSoft: 'rgba(93, 130, 122, 0.12)',
    steel: '#3472a1',
    steelSoft: 'rgba(52, 114, 161, 0.12)',
  },
  dark: {
    bg: '#171916',
    card: '#23271f',
    surface: '#2a2f26',
    surfaceRaised: '#272c23',
    well: '#1b1e18',
    text: '#ecede5',
    muted: '#9ea49a',
    border: '#363b32',
    hairline: 'rgb(236 237 229 / 0.1)',
    inkRing: 'rgb(255 255 255 / 0.09)',
    accent: '#d6a36a',
    accentSoft: 'rgba(214, 163, 106, 0.13)',
    accentText: '#e0b57f',
    contrast: '#91b8aa',
    contrastSoft: 'rgba(145, 184, 170, 0.13)',
    steel: '#6fa3d0',
    steelSoft: 'rgba(9, 86, 140, 0.32)',
  },
};

const MIN_AUTO_HEIGHT = 140;
const MAX_AUTO_HEIGHT_DESKTOP = 860;
const MAX_AUTO_HEIGHT_MOBILE = 1280;
const getMaxAutoHeight = () =>
  window.innerWidth <= 640 ? MAX_AUTO_HEIGHT_MOBILE : MAX_AUTO_HEIGHT_DESKTOP;

export function getActiveTheme(): DemoTheme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function buildTokenDeclarations(theme: DemoTheme): string {
  const t = DEMO_TOKENS[theme];
  return [
    `color-scheme: ${theme}`,
    `--blog-font-body: system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`,
    `--blog-font-mono: 'SF Mono', ui-monospace, 'Cascadia Code', Consolas, 'PingFang SC', 'Microsoft YaHei', monospace`,
    `--blog-bg: ${t.bg}`,
    `--blog-card: ${t.card}`,
    `--blog-surface: ${t.surface}`,
    `--blog-surface-raised: ${t.surfaceRaised}`,
    `--blog-well: ${t.well}`,
    `--blog-text: ${t.text}`,
    `--blog-muted: ${t.muted}`,
    `--blog-border: ${t.border}`,
    `--blog-hairline: ${t.hairline}`,
    `--blog-ink-ring: ${t.inkRing}`,
    `--blog-accent: ${t.accent}`,
    `--blog-accent-soft: ${t.accentSoft}`,
    `--blog-accent-text: ${t.accentText}`,
    `--blog-contrast: ${t.contrast}`,
    `--blog-contrast-soft: ${t.contrastSoft}`,
    `--blog-steel: ${t.steel}`,
    `--blog-steel-soft: ${t.steelSoft}`,
  ].join('; ');
}

function buildBridgeScript(demoId: string, autoResize: boolean): string {
  const closeTag = '<' + '/script>';
  return [
    '<script>',
    '(function(){',
    `  var ID = ${JSON.stringify(demoId)};`,
    `  var AUTO = ${autoResize ? 'true' : 'false'};`,
    `  var TOKENS = ${JSON.stringify(DEMO_TOKENS)};`,
    '  function applyTheme(th){',
    '    var next = th === "dark" ? "dark" : "light";',
    '    var tk = TOKENS[next];',
    '    var rootEl = document.documentElement;',
    '    rootEl.dataset.theme = next;',
    '    var s = rootEl.style;',
    '    s.colorScheme = next;',
    '    s.setProperty("--blog-bg", tk.bg);',
    '    s.setProperty("--blog-card", tk.card);',
    '    s.setProperty("--blog-surface", tk.surface);',
    '    s.setProperty("--blog-surface-raised", tk.surfaceRaised);',
    '    s.setProperty("--blog-well", tk.well);',
    '    s.setProperty("--blog-text", tk.text);',
    '    s.setProperty("--blog-muted", tk.muted);',
    '    s.setProperty("--blog-border", tk.border);',
    '    s.setProperty("--blog-hairline", tk.hairline);',
    '    s.setProperty("--blog-ink-ring", tk.inkRing);',
    '    s.setProperty("--blog-accent", tk.accent);',
    '    s.setProperty("--blog-accent-soft", tk.accentSoft);',
    '    s.setProperty("--blog-accent-text", tk.accentText);',
    '    s.setProperty("--blog-contrast", tk.contrast);',
    '    s.setProperty("--blog-contrast-soft", tk.contrastSoft);',
    '    s.setProperty("--blog-steel", tk.steel);',
    '    s.setProperty("--blog-steel-soft", tk.steelSoft);',
    '  }',
    '  function syncRange(el){',
    '    if (!el || el.tagName !== "INPUT" || el.type !== "range") return;',
    '    var min = el.min === "" ? 0 : Number(el.min);',
    '    var max = el.max === "" ? 100 : Number(el.max);',
    '    var val = Number(el.value);',
    '    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;',
    '    if (!Number.isFinite(pct)) pct = 0;',
    '    pct = Math.max(0, Math.min(100, pct));',
    '    el.style.setProperty("--tl-range-pct", pct.toFixed(2) + "%");',
    '  }',
    '  function syncAllRanges(){',
    '    document.querySelectorAll(\'input[type="range"]\').forEach(syncRange);',
    '  }',
    '  syncAllRanges();',
    '  window.addEventListener("DOMContentLoaded", syncAllRanges);',
    '  window.addEventListener("load", syncAllRanges);',
    '  document.addEventListener("input", function(e){ syncRange(e.target); }, true);',
    '  document.addEventListener("change", function(e){ syncRange(e.target); }, true);',
    '  document.addEventListener("click", function(){ requestAnimationFrame(syncAllRanges); }, true);',
    '  window.addEventListener("message", function(e){',
    '    if (e.source !== window.parent) return;',
    '    if (e.data && e.data.type === "blog:theme") applyTheme(e.data.theme);',
    '  });',
    '  window.addEventListener("keydown", function(e){',
    '    if (e.key === "Escape") {',
    '      window.parent.postMessage({ type: "blog:escape", id: ID }, "*");',
    '    }',
    '  });',
    '  if (!AUTO) return;',
    '  var root = document.getElementById("__demo_root__");',
    '  var lastSent = 0;',
    '  var burstGrowths = 0;',
    '  var burstTimer = 0;',
    '  function measureHeight(){',
    '    var body = document.body;',
    '    if (!body) return 0;',
    '    var cs = getComputedStyle(body);',
    '    if (root) {',
    '      var py = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);',
    '      return Math.ceil(root.getBoundingClientRect().height + py + 2);',
    '    }',
    '    var pb = parseFloat(cs.paddingBottom) || 0;',
    '    var maxBottom = 0;',
    '    for (var i = 0; i < body.children.length; i++) {',
    '      var el = body.children[i];',
    '      if (!(el instanceof HTMLElement)) continue;',
    '      var pos = getComputedStyle(el).position;',
    '      if (pos === "fixed" || pos === "absolute") continue;',
    '      var b = el.getBoundingClientRect().bottom + window.scrollY;',
    '      if (b > maxBottom) maxBottom = b;',
    '    }',
    '    var fallback = body.offsetHeight || 0;',
    '    return Math.ceil(Math.max(maxBottom + pb + 2, fallback));',
    '  }',
    '  function sendH(){',
    '    var h = measureHeight();',
    '    if (!h) return;',
    '    if (lastSent && Math.abs(h - lastSent) < 2) return;',
    '    if (!root && lastSent && h > lastSent) {',
    '      if (burstGrowths >= 6) return;',
    '      burstGrowths++;',
    '      clearTimeout(burstTimer);',
    '      burstTimer = setTimeout(function(){ burstGrowths = 0; }, 300);',
    '    }',
    '    lastSent = h;',
    '    window.parent.postMessage({ type: "blog:height", id: ID, height: h }, "*");',
    '  }',
    '  var target = root || document.body;',
    '  if ("ResizeObserver" in window && target) { new ResizeObserver(sendH).observe(target); }',
    '  window.addEventListener("load", sendH);',
    '  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(sendH); }',
    '  setTimeout(sendH, 40);',
    '})();',
    closeTag,
  ].join('\n');
}

function injectIntoFullDocument(rawCode: string, demoId: string, theme: DemoTheme, autoResize: boolean): string {
  const tokenStyle = `<style data-blog-tokens>:root { ${buildTokenDeclarations(theme)}; }</style>\n<style data-blog-kit>\n${demoKitCss}\n</style>`;
  const bridge = buildBridgeScript(demoId, autoResize);

  let html = rawCode;

  if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b([^>]*)>/i, (_full, attrs: string) => {
      if (/\bdata-theme\s*=/i.test(attrs)) {
        return `<html${attrs.replace(/\bdata-theme\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, `data-theme="${theme}"`)}>`;
      }
      return `<html${attrs} data-theme="${theme}">`;
    });
  }

  if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (m) => `${m}\n${tokenStyle}`);
  } else if (/<html\b[^>]*>/i.test(html)) {
    html = html.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>${tokenStyle}</head>`);
  } else {
    html = `${tokenStyle}\n${html}`;
  }

  const lower = html.toLowerCase();
  const bodyEndIdx = lower.lastIndexOf('</body>');
  if (bodyEndIdx !== -1) {
    html = `${html.slice(0, bodyEndIdx)}${bridge}\n${html.slice(bodyEndIdx)}`;
  } else {
    html = `${html}\n${bridge}`;
  }

  return html;
}

export function buildDemoSrcdoc(
  rawCode: string,
  demoId: string,
  theme: DemoTheme,
  options?: { autoResize?: boolean },
): string {
  const autoResize = options?.autoResize !== false;
  if (/<!doctype\s+html|<html[\s>]/i.test(rawCode)) {
    return injectIntoFullDocument(rawCode, demoId, theme, autoResize);
  }

  const baseCss = [
    `:root { ${buildTokenDeclarations(theme)}; }`,
    '#__demo_root__ { display: flow-root; padding: 16px; }',
    '#__demo_root__:has(> .tl-demo) { padding: 0; }',
  ].join('\n');

  return [
    '<!doctype html>',
    `<html lang="zh-CN" data-theme="${theme}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<style data-blog-tokens>\n${baseCss}\n</style>`,
    `<style data-blog-kit>\n${demoKitCss}\n</style>`,
    '</head>',
    '<body>',
    `<div id="__demo_root__">\n${rawCode}\n</div>`,
    buildBridgeScript(demoId, autoResize),
    '</body>',
    '</html>',
  ].join('\n');
}

interface MountedDemo {
  frame: HTMLIFrameElement;
  fixedHeight: number | null;
}

let demoCtrl: AbortController | undefined;
let demoIo: IntersectionObserver | undefined;
let demoMo: MutationObserver | undefined;
let seq = 0;

function cleanupHtmlDemos(): void {
  demoCtrl?.abort();
  demoCtrl = undefined;
  demoIo?.disconnect();
  demoIo = undefined;
  demoMo?.disconnect();
  demoMo = undefined;
}

export function initHtmlDemos(): void {
  cleanupHtmlDemos();

  const figures = document.querySelectorAll<HTMLElement>('.html-demo-figure[data-html-demo]:not(.html-demo-missing)');
  const entries = new Map<string, MountedDemo>();

  demoCtrl = new AbortController();
  const { signal } = demoCtrl;

  const parsePayload = (fig: HTMLElement): { code: string; title: string } | null => {
    const scriptEl = fig.querySelector<HTMLScriptElement>('script.html-demo-payload');
    const raw = scriptEl?.textContent;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as { code?: unknown; title?: unknown };
      if (typeof parsed.code !== 'string') return null;
      return {
        code: parsed.code,
        title: typeof parsed.title === 'string' ? parsed.title : '',
      };
    } catch {
      return null;
    }
  };

  if (figures.length > 0) {
    const loaders = new Map<HTMLElement, () => void>();

    if ('IntersectionObserver' in window) {
      demoIo = new IntersectionObserver(
        (ioEntries) => {
          for (const ioEntry of ioEntries) {
            if (!ioEntry.isIntersecting) continue;
            const fig = ioEntry.target as HTMLElement;
            loaders.get(fig)?.();
          }
        },
        { rootMargin: '240px 0px' },
      );
    }

    figures.forEach((fig) => {
      const payload = parsePayload(fig);
      const frame = fig.querySelector<HTMLIFrameElement>('iframe[data-html-demo-frame]');
      if (!payload || !frame) return;

      const rawHeight = fig.dataset.demoHeight ? Number.parseInt(fig.dataset.demoHeight, 10) : Number.NaN;
      const fixedHeight = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : null;
      if (fixedHeight !== null) {
        frame.style.height = `${fixedHeight}px`;
      }

      const figId = `hdemo-${++seq}`;
      entries.set(figId, { frame, fixedHeight });

      const mountFrame = () => {
        demoIo?.unobserve(fig);
        fig.dataset.demoLoaded = '1';
        frame.srcdoc = buildDemoSrcdoc(payload.code, figId, getActiveTheme(), {
          autoResize: fixedHeight === null,
        });
      };

      loaders.set(fig, () => {
        if (fig.dataset.demoLoaded === '1') return;
        mountFrame();
      });

      if (demoIo) {
        demoIo.observe(fig);
      } else {
        mountFrame();
      }

      const resetBtn = fig.querySelector<HTMLButtonElement>('.hdemo-reset');
      resetBtn?.addEventListener(
        'click',
        () => {
          mountFrame();
        },
        { signal },
      );

      const zoomBtn = fig.querySelector<HTMLButtonElement>('.hdemo-zoom');
      zoomBtn?.addEventListener(
        'click',
        () => {
          document.dispatchEvent(
            new CustomEvent('lightbox:open-html-demo', {
              detail: { code: payload.code, title: payload.title },
            }),
          );
        },
        { signal },
      );
    });
  }

  window.addEventListener(
    'message',
    (e) => {
      const data = e.data as { type?: unknown; id?: unknown; height?: unknown } | null;
      if (!data || data.type !== 'blog:height' || typeof data.id !== 'string') return;
      if (typeof data.height !== 'number' || !Number.isFinite(data.height)) return;

      const entry = entries.get(data.id);
      if (!entry || entry.fixedHeight !== null) return;
      if (!entry.frame.contentWindow || e.source !== entry.frame.contentWindow) return;

      const clamped = Math.min(getMaxAutoHeight(), Math.max(MIN_AUTO_HEIGHT, Math.round(data.height)));
      entry.frame.style.height = `${clamped}px`;
    },
    { signal },
  );

  // 主题变化同步到正文中及全屏灯箱里所有已挂载的 Demo iframe
  demoMo = new MutationObserver(() => {
    const theme = getActiveTheme();
    document.querySelectorAll<HTMLIFrameElement>('iframe[data-html-demo-frame]').forEach((frame) => {
      if (frame.contentWindow && frame.hasAttribute('srcdoc')) {
        frame.contentWindow.postMessage({ type: 'blog:theme', theme }, '*');
      }
    });
  });
  demoMo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  document.addEventListener('astro:before-swap', cleanupHtmlDemos, { signal, once: true });
}
