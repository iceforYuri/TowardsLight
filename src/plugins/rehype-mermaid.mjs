/**
 * mermaid 代码块构建期渲染(清爽微圆角矢量风 · 宣纸/苔墨双主题)。
 *
 * 管线:找 pre > code.language-mermaid → mermaid-isomorphic(playwright chromium)
 * 明暗主题各渲一份 SVG → 包成 figure(放大查看 / 图·代码切换 / 复制),
 * 原代码块保留为「代码」视图(复制按钮与语言徽章由 code-copy 与 langBadge 逻辑自动接管)。
 *
 * 视觉:look: 'classic' + theme: 'base' + 宣纸三色池 themeVariables + 微圆角细线 themeCSS,
 * 脱离 Mermaid 默认紫黄配色,与正文卡片/M3 环/表格保持同一几何质感。
 *
 * 兜底:chromium 不可用(CI 缺依赖等)或图源语法错误 → 保留原代码块并告警,
 * 构建不炸。与 image-guard 同一哲学。
 */
import { createMermaidRenderer } from 'mermaid-isomorphic';

let renderer = null;
let broken = false;
let seq = 0;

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

async function renderDual(source) {
  if (broken) return null;
  try {
    renderer ??= createMermaidRenderer();
    const id = seq++;
    // mermaid-isomorphic 共享浏览器不支持并发调用(结果会丢),明暗两份串行渲
    const light = (
      await renderer([source], {
        mermaidConfig: { ...BASE_CONFIG, themeVariables: LIGHT_VARS },
        prefix: `mmd-l${id}-`,
      })
    )[0];
    const dark = (
      await renderer([source], {
        mermaidConfig: { ...BASE_CONFIG, themeVariables: DARK_VARS },
        prefix: `mmd-d${id}-`,
      })
    )[0];
    if (!light || light.status !== 'fulfilled') throw light?.reason ?? new Error('渲染无结果');
    if (!dark || dark.status !== 'fulfilled') throw dark?.reason ?? new Error('渲染无结果');
    return [light.value.svg, dark.value.svg];
  } catch (e) {
    console.warn('[mermaid] 渲染失败,保留为代码块:', e);
    const msg = (e && (e.message || e.reason?.message)) || String(e);
    // 语法错误只影响单图;浏览器/环境问题直接熔断,后续图不再尝试
    if (/browser|chromium|playwright|Executable|launch/i.test(msg)) broken = true;
    return null;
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

    for (const { node, parent, index } of jobs) {
      const code = node.children.find((c) => c.type === 'element' && c.tagName === 'code');
      const source = textOf(code).trim();
      const dual = await renderDual(source);
      if (!dual) continue; // 兜底:原样保留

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
        children: icons.map((i) => ({
          type: 'element',
          tagName: 'span',
          properties: { className: ['mmd-ic', i[1]], ariaHidden: 'true' },
          children: [svgIcon(i[0])],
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
