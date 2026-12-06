/**
 * mermaid 代码块构建期渲染(清爽微圆角矢量风 · 宣纸/苔墨双主题)。
 *
 * 管线:找 pre > code.language-mermaid → mermaid-isomorphic(playwright chromium)
 * 明暗主题各渲一份 SVG → 包成 figure(放大查看 / 图·代码切换 / 复制),
 * 原代码块保留为「代码」视图(复制按钮与语言徽章由 code-copy 与 langBadge 逻辑自动接管)。
 *
 * 环境适配:
 * - 本地 Windows/macOS 及已安装 Playwright 浏览器的环境:沿用 Playwright 默认 Chromium；
 * - Vercel / 无头 Linux 容器(如 Amazon Linux 2023):自动切换 @sparticuz/chromium，无需 apt-get / playwright install；
 * - 字体同步:按图内字符码点抽取 public/fonts/fonts.css 中匹配的 TL Sans 400 woff2 切片注入浏览器，
 *   避免精简容器中缺少中文字体导致节点测宽偏移。
 *
 * 视觉:look: 'classic' + theme: 'base' + 宣纸三色池 themeVariables + 微圆角细线 themeCSS,
 * 脱离 Mermaid 默认紫黄配色,与正文卡片/M3 环/表格保持同一几何质感。
 *
 * 兜底:chromium 不可用(CI 缺依赖等)或图源语法错误 → 保留原代码块并告警,
 * 构建不炸。与 image-guard 同一哲学。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMermaidRenderer } from 'mermaid-isomorphic';

let rendererPromise = null;
let broken = false;
let seq = 0;

let fontSlicesCache = null;
let tmpFontDir = null;
const fontCssUrlCache = new Map();

const FONT_STACK = "'TL Sans', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";

const LIGHT_VARS = {
  darkMode: false,
  background: 'transparent',
  fontFamily: FONT_STACK,
  fontSize: '14px',
  primaryColor: '#fdfdfa',
  primaryTextColor: '#1b1d1a',
  primaryBorderColor: '#52766f',
  secondaryColor: '#f2f5f3',
  secondaryTextColor: '#1b1d1a',
  secondaryBorderColor: '#8fa8a2',
  tertiaryColor: '#f7f7f2',
  tertiaryTextColor: '#1b1d1a',
  tertiaryBorderColor: '#c9cec4',
  mainBkg: '#fdfdfa',
  nodeBorder: '#52766f',
  nodeTextColor: '#1b1d1a',
  lineColor: '#6b6f67',
  edgeLabelBackground: '#f4f5f1',
  clusterBkg: '#f7f7f2',
  clusterBorder: '#d2d6cb',
  titleColor: '#1b1d1a',
  actorBkg: '#fdfdfa',
  actorBorder: '#52766f',
  actorTextColor: '#1b1d1a',
  actorLineColor: '#b9bfb3',
  signalColor: '#52766f',
  signalTextColor: '#1b1d1a',
  labelBoxBkgColor: '#f4f5f1',
  labelBoxBorderColor: '#c9cec4',
  labelTextColor: '#1b1d1a',
  loopTextColor: '#6b6f67',
  noteBkgColor: '#faf0ec',
  noteBorderColor: '#bc6353',
  noteTextColor: '#1b1d1a',
  activationBkgColor: '#eef3f1',
  activationBorderColor: '#52766f',
};

const DARK_VARS = {
  darkMode: true,
  background: 'transparent',
  fontFamily: FONT_STACK,
  fontSize: '14px',
  primaryColor: '#282d24',
  primaryTextColor: '#ecede5',
  primaryBorderColor: '#7aa294',
  secondaryColor: '#232820',
  secondaryTextColor: '#ecede5',
  secondaryBorderColor: '#5f7e73',
  tertiaryColor: '#21251e',
  tertiaryTextColor: '#ecede5',
  tertiaryBorderColor: '#3f453b',
  mainBkg: '#282d24',
  nodeBorder: '#7aa294',
  nodeTextColor: '#ecede5',
  lineColor: '#8d948a',
  edgeLabelBackground: '#1f231c',
  clusterBkg: '#21251e',
  clusterBorder: '#3f453b',
  titleColor: '#ecede5',
  actorBkg: '#282d24',
  actorBorder: '#7aa294',
  actorTextColor: '#ecede5',
  actorLineColor: '#4a5246',
  signalColor: '#91b8aa',
  signalTextColor: '#ecede5',
  labelBoxBkgColor: '#23271f',
  labelBoxBorderColor: '#3f453b',
  labelTextColor: '#ecede5',
  loopTextColor: '#9ea49a',
  noteBkgColor: '#312921',
  noteBorderColor: '#d6a36a',
  noteTextColor: '#ecede5',
  activationBkgColor: '#2a332e',
  activationBorderColor: '#91b8aa',
};

const THEME_CSS = [
  '.node rect, .node .label-container, .actor { rx: 8px; ry: 8px; stroke-width: 1.35px; }',
  '.node polygon { stroke-width: 1.35px; stroke-linejoin: round; }',
  '.cluster rect { rx: 10px; ry: 10px; stroke-dasharray: 4 3; }',
  '.edgePath .path, .flowchart-link { stroke-width: 1.35px; }',
  '.edgeLabel rect { rx: 5px; ry: 5px; opacity: 0.94; }',
  '.note { rx: 7px; ry: 7px; stroke-width: 1.25px; }',
].join(' ');

const BASE_CONFIG = {
  look: 'classic',
  theme: 'base',
  themeCSS: THEME_CSS,
  flowchart: { curve: 'basis', nodeSpacing: 36, rankSpacing: 44, padding: 14 },
};

function parseUnicodeRanges(rangeStr) {
  return rangeStr
    .split(',')
    .map((part) => part.trim().replace(/^U\+/i, ''))
    .filter(Boolean)
    .map((part) => {
      const [startHex, endHex] = part.split('-');
      const start = Number.parseInt(startHex, 16);
      const end = endHex ? Number.parseInt(endHex, 16) : start;
      return [start, end];
    })
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end));
}

/** 从 public/fonts/fonts.css 读取并缓存 TL Sans 400 的按 unicode-range 切分块 */
function loadTlSansSlices() {
  if (fontSlicesCache !== null) return fontSlicesCache;
  const fontsCssPath = path.resolve(import.meta.dirname, '../../public/fonts/fonts.css');
  if (!fs.existsSync(fontsCssPath)) {
    fontSlicesCache = [];
    return fontSlicesCache;
  }

  const fontsDirUrl = pathToFileURL(path.dirname(fontsCssPath)).href.replace(/\/$/, '');
  const raw = fs.readFileSync(fontsCssPath, 'utf8');
  const blocks = [...raw.matchAll(/@font-face\s*\{[\s\S]*?\}/g)].map((m) => m[0]);

  const slices = [];
  for (const rawBlock of blocks) {
    if (!rawBlock.includes("'TL Sans'") || !/font-weight:\s*400\b/.test(rawBlock)) continue;
    const rangeMatch = rawBlock.match(/unicode-range:\s*([^;]+);/i);
    if (!rangeMatch) continue;
    const ranges = parseUnicodeRanges(rangeMatch[1]);
    if (!ranges.length) continue;
    const block = rawBlock.replace(/url\(\.\/([^)]+)\)/g, (_m, rel) => `url("${fontsDirUrl}/${rel}")`);
    slices.push({ idx: slices.length, ranges, block });
  }

  fontSlicesCache = slices;
  return fontSlicesCache;
}

/**
 * 为一组 Mermaid 图源码生成按字符按需裁剪的 TL Sans 字体 CSS 文件（存于系统临时目录）。
 * 只加载本页图谱真正用到的字形分片，避免将 300+ 个 woff2 全量喂给 Chromium。
 */
function resolveFontCssUrl(sources) {
  const slices = loadTlSansSlices();
  if (!slices.length) return undefined;

  const cps = new Set();
  for (const src of sources) {
    for (const ch of src) {
      const cp = ch.codePointAt(0);
      if (cp !== undefined) cps.add(cp);
    }
  }
  if (!cps.size) return undefined;

  const picked = slices.filter((slice) => {
    for (const cp of cps) {
      for (const [start, end] of slice.ranges) {
        if (cp >= start && cp <= end) return true;
      }
    }
    return false;
  });
  if (!picked.length) return undefined;

  const key = picked.map((s) => s.idx).join('-');
  const cached = fontCssUrlCache.get(key);
  if (cached) return cached;

  if (!tmpFontDir) {
    tmpFontDir = path.join(os.tmpdir(), `towardslight-mermaid-${process.pid}`);
    fs.mkdirSync(tmpFontDir, { recursive: true });
    process.once('exit', () => {
      try {
        fs.rmSync(tmpFontDir, { recursive: true, force: true });
      } catch {
        // 清理临时字体目录失败不阻塞进程退出
      }
    });
  }

  const outFile = path.join(tmpFontDir, `tl-sans-${fontCssUrlCache.size}.css`);
  fs.writeFileSync(
    outFile,
    picked.map((s) => s.block).join('\n'),
    'utf8',
  );
  const fileUrl = pathToFileURL(outFile);
  fontCssUrlCache.set(key, fileUrl);
  return fileUrl;
}

/** 在 Vercel / 无系统 Chromium 依赖的 Linux 环境中解析 @sparticuz/chromium 启动参数 */
async function resolveLaunchOptions() {
  if (process.platform !== 'linux') return undefined;

  let hasPlaywrightBrowser = false;
  try {
    const { chromium } = await import('playwright');
    const defPath = chromium.executablePath();
    hasPlaywrightBrowser = Boolean(defPath && fs.existsSync(defPath));
  } catch {
    hasPlaywrightBrowser = false;
  }

  if (hasPlaywrightBrowser && !process.env.VERCEL) {
    return undefined;
  }

  try {
    // 若运行于未带 VERCEL 标记的 Amazon Linux 2023 容器，导入前补齐运行时提示以触发 al2023.tar.br 解压
    if (!process.env.VERCEL && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
      try {
        const osRelease = fs.readFileSync('/etc/os-release', 'utf8');
        if (/amzn/i.test(osRelease) && /2023/.test(osRelease)) {
          process.env.AWS_LAMBDA_JS_RUNTIME = 'nodejs24.x';
        }
      } catch {
        // 非标准系统或无权读取 /etc/os-release 时跳过
      }
    }

    const mod = await import('@sparticuz/chromium');
    const sparticuz = mod.default ?? mod;
    sparticuz.setGraphicsMode = false;
    const executablePath = await sparticuz.executablePath();
    // 剔除带引号的 --headless='shell'，由 Playwright 自身的 headless: true 统一接管无头标志
    const args = sparticuz.args.filter((arg) => typeof arg === 'string' && !arg.startsWith('--headless'));
    return { executablePath, args, headless: true };
  } catch (e) {
    console.warn('[mermaid] @sparticuz/chromium 初始化失败,回退默认浏览器:', e);
    return undefined;
  }
}

async function getRenderer() {
  rendererPromise ??= resolveLaunchOptions().then((launchOptions) =>
    createMermaidRenderer(launchOptions ? { launchOptions } : undefined),
  );
  return rendererPromise;
}

function isBrowserEnvError(err) {
  const msg = (err && (err.message || err.reason?.message)) || String(err);
  return /browser|chromium|playwright|Executable|launch|shared libraries|libnss|ENOENT/i.test(msg);
}

/** 批量渲染同一篇文章中的全部 Mermaid 图（明暗两套各自复用同一次浏览器实例） */
async function renderBatch(sources) {
  if (broken || !sources.length) return sources.map(() => null);
  try {
    const render = await getRenderer();
    const id = seq++;
    const fontCssUrl = resolveFontCssUrl(sources);
    // mermaid-isomorphic 共享浏览器不支持并发调用(结果会丢),明暗两份串行渲
    const light = await render(sources, {
      css: fontCssUrl,
      mermaidConfig: { ...BASE_CONFIG, themeVariables: LIGHT_VARS },
      prefix: `mmd-l${id}-`,
    });
    const dark = await render(sources, {
      css: fontCssUrl,
      mermaidConfig: { ...BASE_CONFIG, themeVariables: DARK_VARS },
      prefix: `mmd-d${id}-`,
    });

    return sources.map((_src, i) => {
      const l = light[i];
      const d = dark[i];
      if (!l || l.status !== 'fulfilled') {
        const reason = l?.reason ?? new Error('浅色图渲染无结果');
        console.warn('[mermaid] 渲染失败,保留为代码块:', reason);
        if (isBrowserEnvError(reason)) broken = true;
        return null;
      }
      if (!d || d.status !== 'fulfilled') {
        const reason = d?.reason ?? new Error('深色图渲染无结果');
        console.warn('[mermaid] 渲染失败,保留为代码块:', reason);
        if (isBrowserEnvError(reason)) broken = true;
        return null;
      }
      return [l.value.svg, d.value.svg];
    });
  } catch (e) {
    console.warn('[mermaid] 渲染失败,保留为代码块:', e);
    if (isBrowserEnvError(e)) broken = true;
    return sources.map(() => null);
  }
}

/** 收集 hast 文本节点内容 */
function textOf(node) {
  if (node.type === 'text') return node.value;
  return (node.children ?? []).map(textOf).join('');
}

function isMermaidPre(node) {
  if (node.type !== 'element' || node.tagName !== 'pre') return false;
  // hast 属性是驼峰式:data-language → dataLanguage(langBadge transformer 在 shiki 阶段写入)
  if (node.properties?.dataLanguage === 'mermaid') return true;
  const code = node.children?.find((c) => c.type === 'element' && c.tagName === 'code');
  const cls = code?.properties?.className;
  return Array.isArray(cls) && cls.includes('language-mermaid');
}

function walk(node, fn, parent = null, index = -1) {
  fn(node, parent, index);
  if (Array.isArray(node.children)) {
    node.children.forEach((c, i) => walk(c, fn, node, i));
  }
}

export function rehypeMermaid() {
  return async (tree) => {
    const jobs = [];
    walk(tree, (node, parent, index) => {
      if (parent && isMermaidPre(node)) jobs.push({ node, parent, index });
    });
    if (!jobs.length) return;

    const sources = jobs.map(({ node }) => {
      const code = node.children.find((c) => c.type === 'element' && c.tagName === 'code');
      return textOf(code).trim();
    });
    const duals = await renderBatch(sources);

    for (let i = 0; i < jobs.length; i++) {
      const dual = duals[i];
      if (!dual) continue; // 兜底:原样保留
      const { node, parent, index } = jobs[i];

      // 源码视图:保持 astro-code 结构(hast 属性驼峰式);dataCopyBound 让
      // code-copy 跳过它——复制键收进 figure 的工具排,不在 pre 里重复注入
      node.properties = node.properties || {};
      const existingCls = node.properties.className;
      const clsArr = Array.isArray(existingCls)
        ? existingCls
        : typeof existingCls === 'string'
          ? existingCls.split(/\s+/)
          : [];
      node.properties.className = [...new Set([...clsArr, 'astro-code', 'mermaid-source'])];
      node.properties.dataLanguage = 'mermaid';
      node.properties.dataCopyBound = '1';

      const svgIcon = (paths) => ({
        type: 'raw',
        value: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
      });
      const ICON_ZOOM =
        '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>';
      const ICON_IMG =
        '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>';
      const ICON_CODE = '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>';
      const ICON_COPY =
        '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>';
      const ICON_CHECK = '<path d="M20 6 9 17l-5-5"/>';

      const iconBtn = (cls, label, icons) => ({
        type: 'element',
        tagName: 'button',
        properties: { type: 'button', className: ['mmd-btn', cls], ariaLabel: label, title: label },
        children: icons.map((ic) => ({
          type: 'element',
          tagName: 'span',
          properties: { className: ['mmd-ic', ic[1]], ariaHidden: 'true' },
          children: [svgIcon(ic[0])],
        })),
      });

      parent.children[index] = {
        type: 'element',
        tagName: 'figure',
        properties: { className: ['mermaid-figure'], dataMermaidFigure: '', dataView: 'diagram' },
        children: [
          {
            type: 'element',
            tagName: 'div',
            properties: { className: ['mermaid-chrome'] },
            children: [
              {
                type: 'element',
                tagName: 'span',
                properties: { className: ['mermaid-badge'] },
                children: [{ type: 'text', value: 'mermaid' }],
              },
              iconBtn('mmd-zoom', '放大查看', [[ICON_ZOOM, 'ic-zoom']]),
              iconBtn('mmd-toggle', '切换图/代码', [
                [ICON_CODE, 'ic-code'],
                [ICON_IMG, 'ic-img'],
              ]),
              iconBtn('mmd-copy', '复制图源', [
                [ICON_COPY, 'ic-copy'],
                [ICON_CHECK, 'ic-check'],
              ]),
            ],
          },
          {
            type: 'element',
            tagName: 'div',
            properties: { className: ['mermaid-canvas'] },
            children: [
              {
                type: 'element',
                tagName: 'div',
                properties: { className: ['mermaid-svg', 'mermaid-svg-light'] },
                children: [{ type: 'raw', value: dual[0] }],
              },
              {
                type: 'element',
                tagName: 'div',
                properties: { className: ['mermaid-svg', 'mermaid-svg-dark'] },
                children: [{ type: 'raw', value: dual[1] }],
              },
            ],
          },
          node, // 代码视图
        ],
      };
    }
  };
}
