/**
 * remark-html-demo 的单元测试：真实 remark 管线 (fromMarkdown → remarkHtmlDemo → toHast → toHtml)，
 * 不依赖 dev server。用法：node scripts/test-html-demo.mjs
 */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';
import { parseDemoMeta, remarkHtmlDemo } from '../src/plugins/remark-html-demo.mjs';

let passed = 0;
function ok(name) {
  passed++;
  console.log(`  ✓ ${name}`);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-html-demo-'));
const postsDir = path.join(tmp, 'posts');
const demosDir = path.join(postsDir, 'demos');
fs.mkdirSync(demosDir, { recursive: true });

function render(md, filePath = path.join(postsDir, 'sample.md')) {
  const mdast = fromMarkdown(md);
  const file = { dirname: path.dirname(filePath), path: filePath };
  remarkHtmlDemo()(mdast, file);
  const hast = toHast(mdast);
  return toHtml(hast);
}

// 1. 内联 html demo 渲染结构与严沙箱（方案 A 纯预览：无源码切页/编辑器/复制按钮）
{
  const md = [
    '```html demo title="计数器示例"',
    '<button id="btn">0</button>',
    '<script>btn.onclick = () => btn.textContent++;</script>',
    '```',
  ].join('\n');
  const html = render(md);

  assert.ok(html.includes('class="html-demo-figure"'), '包含 html-demo-figure');
  assert.ok(html.includes('class="html-demo-box"'), '包含 html-demo-box');
  assert.ok(html.includes('class="html-demo-title">计数器示例<'), '展示标题');
  assert.ok(html.includes('class="html-demo-badge">demo<'), '包含 demo 徽章');
  assert.ok(html.includes('class="hdemo-btn hdemo-reset"'), '包含重置按钮');
  assert.ok(html.includes('class="hdemo-btn hdemo-zoom"'), '包含全屏按钮');
  assert.ok(html.includes('sandbox="allow-scripts allow-forms allow-modals"'), '严格沙箱属性');
  assert.ok(!html.includes('allow-same-origin'), '绝不放行 allow-same-origin');
  assert.ok(!html.includes('textarea') && !html.includes('view-tabs'), '方案 A 不包含源码编辑器或视图切页');

  const payloadMatch = html.match(/<script type="application\/json" class="html-demo-payload">([\s\S]*?)<\/script>/);
  assert.ok(payloadMatch, '输出 payload script');
  const parsed = JSON.parse(payloadMatch[1]);
  assert.equal(parsed.title, '计数器示例');
  assert.ok(parsed.code.includes('<button id="btn">0</button>'), 'payload 完整保留 HTML');
  assert.ok(parsed.code.includes('</script>'), 'JSON 解析后还原原始 </script>');
  ok('内联 html demo：严格沙箱、纯预览顶栏与 JSON payload');
}

// 2. 常规代码块不受影响
{
  const md = [
    '```html',
    '<div>plain html</div>',
    '```',
    '',
    '```html title="not-a-demo"',
    '<div>titled html</div>',
    '```',
    '',
    '```html demo2',
    '<div>demo2</div>',
    '```',
    '',
    '```js demo',
    'console.log(1);',
    '```',
  ].join('\n');
  const html = render(md);

  assert.ok(!html.includes('html-demo-figure'), '非 html demo 块不转换');
  assert.ok(html.includes('class="language-html"'), '普通 html 代码块保留');
  assert.ok(html.includes('class="language-js"'), 'js demo 不被误吞');
  ok('常规 html / 非 demo 代码块原样保留');
}

// 3. Meta 属性解析（单/双引号、无引号、height 限幅、caption）
{
  const meta = parseDemoMeta(`demo title='单引号标题' height=90 caption="说明文字"`);
  assert.equal(meta.isDemo, true);
  assert.equal(meta.title, '单引号标题');
  assert.equal(meta.height, 120, 'height 下限钳制到 120');
  assert.equal(meta.caption, '说明文字');

  const metaMax = parseDemoMeta('demo height=9999');
  assert.equal(metaMax.height, 1200, 'height 上限钳制到 1200');

  const metaBad = parseDemoMeta('demo height=auto');
  assert.equal(metaBad.height, null, '非数字 height 忽略');

  const html = render('```html demo title="高定高度" height="360" caption="FIG 说明"\n<div>ok</div>\n```');
  assert.ok(html.includes('data-demo-height="360"'), '写入 data-demo-height');
  assert.ok(html.includes('style="height: 360px;"'), 'iframe 写入固定高度');
  const boxEnd = html.indexOf('<script type="application/json"');
  const figcapIdx = html.indexOf('<figcaption>FIG 说明</figcaption>');
  assert.ok(figcapIdx > boxEnd, 'figcaption 位于 figure 直接子级（与正文配图编号体系一致）');
  ok('Meta 解析：引号形态、height 限幅与 figcaption 位置');
}

// 4. 闭合 </script>、<html><body>、引号、行分隔符安全转义
{
  const tricky = [
    '<!doctype html><html><body>',
    '<script>const msg = "hi \'ok\' </script>";</script>',
    '</body></html>',
  ].join('\u2028');
  const html = render(['```html demo', tricky, '```'].join('\n'));
  const scripts = [...html.matchAll(/<script type="application\/json" class="html-demo-payload">([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, '内联 </script> 不提前截断 payload script');
  const parsed = JSON.parse(scripts[0][1]);
  assert.equal(parsed.code, tricky, 'payload 往返零失真还原');
  ok('</script> 与特殊分隔符注入安全');
}

// 5. 外置文件入口（fragment 与完整 HTML 文档）
{
  fs.writeFileSync(path.join(demosDir, 'frag.html'), '<p>外部片段</p>', 'utf8');
  fs.writeFileSync(
    path.join(demosDir, 'full.html'),
    '<!doctype html><html><head><meta charset="utf-8"></head><body><main>完整文档</main></body></html>',
    'utf8',
  );
  const fragHtml = render('```html demo src="./demos/frag.html" title="片段"\n```');
  const fullHtml = render('```html demo src="demos/full.html" title="完整"\n```');
  assert.ok(fragHtml.includes('外部片段'), '读取相对 ./demos 片段文件');
  assert.ok(fullHtml.includes('完整文档'), '读取完整 HTML 文档');
  ok('外置 .html 文件挂载（片段与完整文档）');
}

// 6. 缺失文件降级占位 + 告警，不炸构建
{
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  let html;
  try {
    html = render('```html demo src="./demos/missing.html" title="缺失演示"\n```');
  } finally {
    console.warn = origWarn;
  }
  assert.ok(html.includes('html-demo-missing'), '渲染降级占位卡片');
  assert.ok(html.includes('演示文件无法加载'), '显示可读缺失提示');
  assert.ok(!html.includes('<iframe'), '占位态不挂载空 iframe');
  assert.ok(warnings.some((w) => w.includes('[html-demo]') && w.includes('missing.html')), '输出明确告警');
  ok('缺失外置文件优雅降级且不中断构建');
}

// 7. 越界路径 / 绝对路径 / 远程 URL / 非 HTML 扩展名拦截
{
  fs.writeFileSync(path.join(tmp, 'secret.html'), '<div>secret</div>', 'utf8');
  fs.writeFileSync(path.join(demosDir, 'note.txt'), 'plain text', 'utf8');
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  let html;
  try {
    html = render(
      [
        '```html demo src="../secret.html"\n```',
        '```html demo src="/etc/passwd"\n```',
        '```html demo src="https://example.com/a.html"\n```',
        '```html demo src="./demos/note.txt"\n```',
      ].join('\n\n'),
    );
  } finally {
    console.warn = origWarn;
  }
  assert.ok(!html.includes('<div>secret</div>'), '禁止越出文章目录读取文件');
  assert.ok(!html.includes('plain text'), '禁止读取非 .html/.htm 文件');
  assert.equal(html.match(/class="[^"]*html-demo-missing(?:\s|")/g)?.length, 4, '四类非法路径全部降级拦截');
  assert.equal(html.match(/演示文件无法加载：/g)?.length, 4, '四类非法路径均渲染占位提示');
  assert.equal(warnings.length, 4, '四类非法路径均输出告警');
  ok('路径越界 / 绝对路径 / 远程 URL / 扩展名校验');
}

// 8. 空内联块降级
{
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  let html;
  try {
    html = render('```html demo title="空白演示"\n   \n```');
  } finally {
    console.warn = origWarn;
  }
  assert.ok(html.includes('html-demo-missing') && html.includes('演示内容为空'), '空内联块显示占位提示');
  assert.ok(warnings.some((w) => w.includes('演示内容为空')), '空内联块输出告警');
  ok('空内联块优雅降级');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n全部通过：${passed} 组`);
