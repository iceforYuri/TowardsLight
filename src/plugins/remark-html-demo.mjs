/**
 * 文章内交互 HTML Demo 构建插件（方案 A · 纯预览）：
 *
 * 识别 Markdown 中的 `html demo` 围栏代码块，支持双入口写法：
 * 1. 内联：```html demo title="..." height="360" caption="..."
 * 2. 外置：```html demo src="./demos/foo.html" title="..." height="360" caption="..."
 *
 * 常规 ```html 代码块不带 demo 标记时原样保留给 Shiki 高亮；
 * 匹配的块会直接替换为带严格沙箱 iframe 的 <figure class="html-demo-figure">，
 * 同时通过 <script type="application/json" class="html-demo-payload"> 传递完整源文档供客户端懒挂载、重置与全屏查看。
 */
import fs from 'node:fs';
import path from 'node:path';

const DEMO_META_PREFIX_RE = /^\s*demo(?:\s+|$)/i;
const ATTR_RE = /([a-zA-Z_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 1200;

function h(tagName, properties = {}, children = []) {
  return { type: 'element', tagName, properties, children };
}

function text(value) {
  return { type: 'text', value: String(value) };
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * 解析代码块 meta 行中的 demo 属性。
 * @param {string | null | undefined} meta
 * @returns {{ isDemo: boolean; title: string; src: string; height: number | null; caption: string }}
 */
export function parseDemoMeta(meta) {
  if (typeof meta !== 'string' || !DEMO_META_PREFIX_RE.test(meta)) {
    return { isDemo: false, title: '', src: '', height: null, caption: '' };
  }

  const rest = meta.replace(DEMO_META_PREFIX_RE, '');
  const attrs = Object.create(null);
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(rest)) !== null) {
    const key = m[1].toLowerCase();
    attrs[key] = m[2] ?? m[3] ?? m[4] ?? '';
  }

  let height = null;
  if (typeof attrs.height === 'string') {
    const rawH = attrs.height.trim();
    if (/^\d+$/.test(rawH)) {
      const parsed = Number.parseInt(rawH, 10);
      if (parsed > 0) {
        height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, parsed));
      }
    }
  }

  return {
    isDemo: true,
    title: typeof attrs.title === 'string' ? attrs.title.trim() : '',
    src: typeof attrs.src === 'string' ? attrs.src.trim() : '',
    height,
    caption: typeof attrs.caption === 'string' ? attrs.caption.trim() : '',
  };
}

/** 校验并读取相对文章目录的本地 .html/.htm 演示文件 */
function loadExternalDemo(src, file) {
  const dir = file?.dirname ?? (file?.path ? path.dirname(file.path) : null);
  const article = file?.path ? path.basename(file.path) : '(未知文章)';

  const reject = () => {
    console.warn(`[html-demo] 外部演示文件缺失或路径无效:${src}(${article})`);
    return { ok: false, reason: `演示文件无法加载：${src}` };
  };

  if (!dir || !src) return reject();

  const trimmed = src.trim();
  if (
    !trimmed ||
    /^(?:https?:)?\/\//i.test(trimmed) ||
    /^(?:data|file|javascript):/i.test(trimmed) ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\') ||
    /^[A-Za-z]:/.test(trimmed) ||
    path.isAbsolute(trimmed)
  ) {
    return reject();
  }

  const decoded = safeDecode(trimmed);
  if (
    !decoded ||
    decoded.startsWith('/') ||
    decoded.startsWith('\\') ||
    /^[A-Za-z]:/.test(decoded) ||
    path.isAbsolute(decoded)
  ) {
    return reject();
  }

  const absPath = path.resolve(dir, decoded);
  const rel = path.relative(dir, absPath);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return reject();
  }

  if (!/\.html?$/i.test(absPath)) {
    return reject();
  }

  try {
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      return reject();
    }
    const content = fs.readFileSync(absPath, 'utf8');
    if (!content.trim()) {
      console.warn(`[html-demo] 外部演示文件内容为空:${src}(${article})`);
      return { ok: false, reason: `演示文件内容为空：${src}` };
    }
    return { ok: true, code: content };
  } catch {
    return reject();
  }
}

function buildResetIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '2',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    [
      h('path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }),
      h('path', { d: 'M3 3v5h5' }),
    ],
  );
}

function buildZoomIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '2',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    [
      h('polyline', { points: '15 3 21 3 21 9' }),
      h('polyline', { points: '9 21 3 21 3 15' }),
      h('line', { x1: '21', y1: '3', x2: '14', y2: '10' }),
      h('line', { x1: '3', y1: '21', x2: '10', y2: '14' }),
    ],
  );
}

function buildTitleGroup(title) {
  const children = [];
  if (title) {
    children.push(h('span', { className: ['html-demo-title'] }, [text(title)]));
  }
  children.push(h('span', { className: ['html-demo-badge'] }, [text('demo')]));
  return h('div', { className: ['html-demo-title-group'] }, children);
}

function buildMissingNode(meta, reason) {
  const boxChildren = [
    h('div', { className: ['html-demo-chrome'] }, [buildTitleGroup(meta.title)]),
    h('div', { className: ['html-demo-stage'] }, [
      h('div', { className: ['html-demo-missing-body'] }, [text(reason)]),
    ]),
  ];

  const figureChildren = [h('div', { className: ['html-demo-box'] }, boxChildren)];
  if (meta.caption) {
    figureChildren.push(h('figcaption', {}, [text(meta.caption)]));
  }

  return {
    type: 'htmlDemo',
    data: {
      hName: 'figure',
      hProperties: {
        className: ['html-demo-figure', 'html-demo-missing'],
        dataHtmlDemo: '',
      },
      hChildren: figureChildren,
    },
  };
}

function buildDemoNode(meta, code) {
  const safeJson = JSON.stringify({ code, title: meta.title })
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  const frameProps = {
    className: ['html-demo-frame'],
    dataHtmlDemoFrame: '',
    sandbox: 'allow-scripts allow-forms allow-modals',
    loading: 'lazy',
    title: meta.title || '交互演示',
  };
  if (meta.height !== null) {
    frameProps.style = `height: ${meta.height}px;`;
  }

  const actions = h('div', { className: ['html-demo-actions'] }, [
    h(
      'button',
      {
        type: 'button',
        className: ['hdemo-btn', 'hdemo-reset'],
        ariaLabel: '重置演示',
        title: '重置演示',
      },
      [buildResetIcon(), h('span', {}, [text('重置')])],
    ),
    h(
      'button',
      {
        type: 'button',
        className: ['hdemo-btn', 'hdemo-zoom'],
        ariaLabel: '全屏查看演示',
        title: '全屏查看',
      },
      [buildZoomIcon(), h('span', {}, [text('全屏')])],
    ),
  ]);

  const figureChildren = [
    h('div', { className: ['html-demo-box'] }, [
      h('div', { className: ['html-demo-chrome'] }, [buildTitleGroup(meta.title), actions]),
      h('div', { className: ['html-demo-stage'] }, [h('iframe', frameProps)]),
    ]),
    h(
      'script',
      { type: 'application/json', className: ['html-demo-payload'] },
      [text(safeJson)],
    ),
  ];

  if (meta.caption) {
    figureChildren.push(h('figcaption', {}, [text(meta.caption)]));
  }

  const figureProps = {
    className: ['html-demo-figure'],
    dataHtmlDemo: '',
  };
  if (meta.height !== null) {
    figureProps.dataDemoHeight = String(meta.height);
  }

  return {
    type: 'htmlDemo',
    data: {
      hName: 'figure',
      hProperties: figureProps,
      hChildren: figureChildren,
    },
  };
}

export function remarkHtmlDemo() {
  return (tree, file) => {
    const article = file?.path ? path.basename(file.path) : '(未知文章)';

    const walk = (node) => {
      if (!node || typeof node !== 'object' || !Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (
          child &&
          child.type === 'code' &&
          typeof child.lang === 'string' &&
          child.lang.toLowerCase() === 'html'
        ) {
          const meta = parseDemoMeta(child.meta);
          if (meta.isDemo) {
            if (meta.src) {
              const loaded = loadExternalDemo(meta.src, file);
              node.children[i] = loaded.ok
                ? buildDemoNode(meta, loaded.code)
                : buildMissingNode(meta, loaded.reason);
            } else {
              const inlineCode = typeof child.value === 'string' ? child.value : '';
              if (!inlineCode.trim()) {
                console.warn(`[html-demo] 演示内容为空(${article})`);
                node.children[i] = buildMissingNode(meta, '演示内容为空');
              } else {
                node.children[i] = buildDemoNode(meta, inlineCode);
              }
            }
            continue;
          }
        }
        walk(child);
      }
    };

    walk(tree);
  };
}
