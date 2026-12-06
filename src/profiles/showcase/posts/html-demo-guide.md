---
title: 在文章中嵌入交互式 HTML 部件
description: 介绍 html demo 的双入口写法、围栏参数、TL Demo Kit 轻量组件原语，以及沙箱隔离边界。
pubDate: 2026-11-18
category: 博客搭建
tags: [使用说明, Markdown, HTML]
---

文章里的动态演示不需要切到 MDX，也不必手动引入前端框架。只要在 Markdown 的 `html` 代码围栏后加上 `demo` 标记，构建管线就会把它渲染为带重置、全屏查看与明暗主题同步的隔离交互窗口。

## 两种写法入口

按篇幅选择内联或外置文件即可；不带 `demo` 标记的普通 ```` ```html ```` 代码块会原样保留语法高亮。

### 1. 内联片段（适合几十行以内的小部件）

在 Markdown 中直接写 HTML、`<style>` 与 `<script>` 片段，构建时会自动补全文档结构、博客主题变量和内置组件样式：

````markdown
```html demo title="按钮计数器" caption="点击按钮累计计数"
<div class="tl-demo">
  <div class="tl-section" style="display:flex;align-items:center;gap:10px;">
    <button class="tl-btn tl-btn-primary" id="inc">点我 +1</button>
    <span class="tl-badge" id="out">0 次</span>
  </div>
</div>
<script>
  let n = 0;
  document.getElementById('inc').onclick = () => {
    document.getElementById('out').textContent = `${++n} 次`;
  };
</script>
```
````

### 2. 外置 HTML 文件（适合复杂图示或独立页面）

把完整 HTML 页面或片段放在文章同目录的 `./demos/` 子目录下，通过 `src` 引用，保持 Markdown 正文干净：

````markdown
```html demo src="./demos/softmax-demo.html" title="Softmax 温度采样分布" caption="从相对路径加载完整交互文档"
```
````

外置文件既可以是带 `<!doctype html>` 的完整文档，也可以是轻量 HTML 片段。构建期会自动向 `<head>` 与 `<body>` 注入主题令牌和高度自适应脚本。

## 围栏参数速查

所有参数均写在 `html demo` 同一行上，支持双引号、单引号或无引号写法：

| 参数 | 作用 | 默认行为 / 约束 |
| :--- | :--- | :--- |
| `title` | 卡片左上角与全屏顶栏显示的标题 | 省略时不渲染标题文字，仅保留右侧「重置 / 全屏」按钮 |
| `src` | 相对当前 Markdown 目录的 `.html` / `.htm` 文件路径 | 禁止 `..` 越界路径、绝对路径或远程 `http(s)` 地址 |
| `height` | 指定固定高度（像素，如 `height="320"`） | 省略时按内容自适应（`140–860px`）；填写后限制在 `120–1200px` |
| `caption` | 卡片底部的图注文字 | 自动接入正文 `FIG. XX` 顺序编号，与普通插图一致 |

## TL Demo Kit 轻量组件原语

为了避免每篇演示都从零重写按钮、滑块和分隔线，站点会自动向每个沙箱注入一套零依赖的 **Geist × shadcn/ui** 组件样式（`src/styles/demo-kit.css`）。只要用 `<div class="tl-demo">` 作为根容器，画布就会去掉默认外留白并与外框齐边：

| 类别 | 类名 | 用途说明 |
| :--- | :--- | :--- |
| 布局分隔 | `.tl-demo`、`data-palette="warm"` | 无外框齐边画布；挂 `data-palette="warm"` 可将主交互色切为陶红 |
| 栏位分区 | `.tl-bar`、`.tl-bar-bottom`、`.tl-section`、`.tl-split` | 顶/底工具栏、自动 `1px` 细线分隔的内容区与响应式双栏 |
| 指标带 | `.tl-stats` > `.tl-stat`（`.tl-stat-k` / `.tl-stat-v`） | 细线切分的等宽数字指标栏，窄屏自动折为 2×2 |
| 切换按钮 | `.tl-tabs` / `.tl-tab.is-active`、`.tl-toggles` / `.tl-toggle` | 分段 Tab 与轻开关按钮（支持 `.is-steel` / `.is-contrast` 语义色） |
| 按钮开关 | `.tl-btn`（`-primary` / `-soft` / `-ghost` / `-sm`）、`.tl-switch` | 常规动作按钮与 `aria-checked` 胶囊开关 |
| 进度滑块 | `input[type="range"]`（或 `.tl-range`） | 自动联动 `--tl-range-pct` 绘制左侧实心进度轨 |
| 数据展示 | `.tl-badge`、`.tl-bar-list` / `.tl-bar-track` / `.tl-bar-fill` | 状态小签与 4px 微圆角数据条（`.is-accent` / `.is-contrast` / `.is-steel`） |
| 提示轨迹 | `.tl-callout`、`.tl-note`、`.tl-trace` / `.tl-trace-item`、`.tl-code` | 直条 Callout、均等细框 Note、流水日志与等宽输出区 |

> [!TIP] 轻量交互编写倾向
>
> 1. 当「会动的插图」而非后台控制台来写：每张卡优先围绕 **1 个视觉主角 + 1 组核心交互** 展开，保留充足留白。
> 2. 离散对照优先放 **3–4 个场景预设**；若需展示连续演变或阈值拐点，再额外配 **1 根滑块** 作过程微调。
> 3. 长段解释留给文章正文与 `FIG.` 图注，部件内部尽量只保留 **1 行动态读数** 与必要的数据口径标注。

下面是一个直接用上述原语拼装的内联演示，无需任何第三方库即可自适应排版并响应站点明暗切换：

```html demo title="TL Demo Kit 原语速览" caption="切换交互色板、开关与滑块，观察 TL Demo Kit 原语的实时联动与自适应排版"
<div class="tl-demo" id="kit-demo">
  <div class="tl-bar">
    <div class="tl-tabs" role="tablist" aria-label="交互色板">
      <button type="button" class="tl-tab is-active" data-pal="ink">Geist 墨水</button>
      <button type="button" class="tl-tab" data-pal="warm">暖陶红</button>
    </div>
    <label class="tl-switch-label" for="mode-switch">
      <span>边界警示态</span>
      <button type="button" class="tl-switch" id="mode-switch" role="switch" aria-checked="false"></button>
    </label>
  </div>

  <div class="tl-stats">
    <div class="tl-stat">
      <span class="tl-stat-k">交互色板</span>
      <span class="tl-stat-v" id="stat-pal">ink 默认</span>
    </div>
    <div class="tl-stat">
      <span class="tl-stat-k">分配权重</span>
      <span class="tl-stat-v" id="stat-ratio">64%</span>
    </div>
    <div class="tl-stat">
      <span class="tl-stat-k">状态标识</span>
      <span class="tl-stat-v" id="stat-state">常规基线</span>
    </div>
    <div class="tl-stat">
      <span class="tl-stat-k">主题同步</span>
      <span class="tl-stat-v" id="stat-theme">light</span>
    </div>
  </div>

  <div class="tl-split">
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <label for="ratio-range" style="font-size:12px;font-weight:500;">调整主分配比例</label>
        <span class="tl-badge is-steel tl-tnum" id="ratio-badge">64%</span>
      </div>
      <input class="tl-range" id="ratio-range" type="range" min="10" max="90" step="1" value="64" />
      <div class="tl-bar-list">
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span class="tl-muted">主体保留 (.is-contrast)</span>
            <span class="tl-mono tl-tnum" id="bar-a-val">64%</span>
          </div>
          <div class="tl-bar-track"><div class="tl-bar-fill is-contrast" id="bar-a" style="width:64%;"></div></div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span class="tl-muted">对照通道 (.is-steel)</span>
            <span class="tl-mono tl-tnum" id="bar-b-val">36%</span>
          </div>
          <div class="tl-bar-track"><div class="tl-bar-fill is-steel" id="bar-b" style="width:36%;"></div></div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <span class="tl-muted">告警余量 (.is-accent)</span>
            <span class="tl-mono tl-tnum" id="bar-c-val">22%</span>
          </div>
          <div class="tl-bar-track"><div class="tl-bar-fill is-accent" id="bar-c" style="width:22%;"></div></div>
        </div>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:10px;">
      <div class="tl-callout" id="demo-callout">
        <strong>直条提示（.tl-callout）：</strong>左侧采用直角竖条与微淡染，适合放在卡片内做静态基线或阈值说明。
      </div>
      <div class="tl-note is-contrast" id="demo-note">
        <span><strong>细框说明（.tl-note）：</strong>均匀 1px 细边搭配语义圆点，适合展示瞬时状态与结论对比。</span>
      </div>
      <div class="tl-code" id="snippet-out">&lt;div class="tl-demo"&gt;</div>
    </div>
  </div>
</div>

<script>
  (() => {
    const root = document.getElementById('kit-demo');
    const tabs = [...root.querySelectorAll('.tl-tab')];
    const sw = document.getElementById('mode-switch');
    const range = document.getElementById('ratio-range');
    const statPal = document.getElementById('stat-pal');
    const statRatio = document.getElementById('stat-ratio');
    const statState = document.getElementById('stat-state');
    const statTheme = document.getElementById('stat-theme');
    const ratioBadge = document.getElementById('ratio-badge');
    const barA = document.getElementById('bar-a');
    const barB = document.getElementById('bar-b');
    const barC = document.getElementById('bar-c');
    const barAVal = document.getElementById('bar-a-val');
    const barBVal = document.getElementById('bar-b-val');
    const barCVal = document.getElementById('bar-c-val');
    const callout = document.getElementById('demo-callout');
    const note = document.getElementById('demo-note');
    const snippetOut = document.getElementById('snippet-out');

    let palette = 'ink';
    let warnMode = false;

    function syncThemeText() {
      statTheme.textContent = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    }

    function render() {
      const a = Number(range.value);
      const b = 100 - a;
      const c = Math.max(8, Math.min(92, warnMode ? 100 - a + 18 : Math.round(a * 0.35)));

      if (palette === 'warm') {
        root.dataset.palette = 'warm';
        statPal.textContent = 'warm 陶红';
      } else {
        root.removeAttribute('data-palette');
        statPal.textContent = 'ink 默认';
      }

      statRatio.textContent = `${a}%`;
      ratioBadge.textContent = `${a}%`;
      barA.style.width = `${a}%`;
      barB.style.width = `${b}%`;
      barC.style.width = `${c}%`;
      barAVal.textContent = `${a}%`;
      barBVal.textContent = `${b}%`;
      barCVal.textContent = `${c}%`;

      sw.setAttribute('aria-checked', String(warnMode));
      statState.textContent = warnMode ? '警示高亮' : '常规基线';
      ratioBadge.className = `tl-badge tl-tnum ${warnMode ? 'is-accent' : 'is-steel'}`;

      callout.className = `tl-callout ${warnMode ? 'is-accent' : ''}`.trim();
      note.className = `tl-note ${warnMode ? 'is-accent' : 'is-contrast'}`;

      const palAttr = palette === 'warm' ? ' data-palette="warm"' : '';
      const badgeCls = warnMode ? 'tl-badge is-accent' : 'tl-badge is-steel';
      snippetOut.textContent =
        `<div class="tl-demo"${palAttr}>\n  <span class="${badgeCls}">${a}%</span>\n</div>`;

      syncThemeText();
    }

    tabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        palette = btn.dataset.pal === 'warm' ? 'warm' : 'ink';
        tabs.forEach((b) => b.classList.toggle('is-active', b === btn));
        render();
      });
    });

    sw.addEventListener('click', () => {
      warnMode = !warnMode;
      render();
    });

    range.addEventListener('input', render);

    new MutationObserver(syncThemeText).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    render();
  })();
</script>
```

## 主题变量与自定义样式

即使不套 `.tl-demo`，沙箱默认也会提供 `16px` 四周内边距，并注入全套站点主题令牌与实时切换的 `html[data-theme="light" | "dark"]`：

- **画布与文字**：`--blog-bg`、`--blog-card`、`--blog-surface`、`--blog-surface-raised`、`--blog-well`、`--blog-text`、`--blog-muted`
- **边框与细线**：`--blog-border`、`--blog-hairline`、`--blog-ink-ring`
- **三色语义令牌**：`--blog-accent` / `-soft` / `-text`（陶红强调）、`--blog-contrast` / `-soft`（青绿基线）、`--blog-steel` / `-soft`（钢蓝辅助）
- **字体栈**：`--blog-font-body`（正文字体）与 `--blog-font-mono`（等宽字体）

切忌写死浅色字面量色值，全部改用 `--blog-*` 变量即可在切换深色「苔墨」模式时无刷新同步变色。

## 沙箱隔离与构建注意

- **安全边界**：所有 `iframe` 均以 `sandbox="allow-scripts allow-forms allow-modals"` 挂载，**不启用 `allow-same-origin`**，内部脚本无法访问宿主 DOM、Cookie 或本地存储。
- **懒挂载与全屏**：部件在接近视口（`240px` 预加载边距）时才会注入 `srcdoc`；点击右上角「全屏」可在灯箱中独立放大操作，按 `Esc` 立即关闭并卸载全屏沙箱。
- **路径容错与缓存**：外置文件仅允许指向当前文章目录内部的 `.html` / `.htm`；若文件缺失或路径越界，构建不会中断，而是渲染清晰提示占位。修改外置 `.html` 文件后做静态发布构建时，如未改动引用它的 `.md`，可执行 `npx astro build --force` 刷新内容缓存。

同时查看内联片段与完整外置 HTML 页面的实际混排效果，可前往 [代码、表格与公式](/posts/code-highlight-gallery)。
