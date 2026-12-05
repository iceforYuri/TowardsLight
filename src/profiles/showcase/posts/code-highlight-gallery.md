---
title: 代码、表格与公式
description: 从一个最小构建检查出发，展示代码高亮、可滚动表格、KaTeX 公式和 Mermaid 流程图。
pubDate: 2026-11-17
category: 前端
tags: [Markdown, 排版, Astro]
cover: image/code-highlight-gallery/cover.webp
coverAlt: 钢蓝色工作台上落下一束暖光，带刮擦方格的抽象油画
featured: true
---

一份技术笔记可以同时放命令、结果和原理。这篇用发布前的几项检查展示它们在页面里的区别。

## 代码与命令

围栏后写明语言，例如 `bash` 或 `ts`。代码块会显示语言标记，并提供复制按钮。

```bash
npm run frontmatter:check
npm run build
```

```ts
type Post = { title: string; draft?: boolean };

function publishedTitles(posts: Post[]): string[] {
  return posts.filter((post) => !post.draft).map((post) => post.title);
}
```

## 用表格记录检查结果

下面是四项示例检查。窄屏上可以在表格区域内横向滑动。

| 检查项 | 执行阶段 | 预期结果 | 失败时先看 |
| :--- | :--- | :--- | :--- |
| 文章元数据 | 提交前 | 必填字段存在且日期可解析 | Markdown 顶部的 YAML |
| 封面与插图 | 本地预览 | 文章页的封面和正文图加载成功 | 引用路径与文件名大小写 |
| 草稿状态 | 生成文章列表 | 草稿不会出现在 RSS 与归档里 | 文章的 `draft` 字段 |
| 页面构建 | 部署前 | 静态输出生成到 `dist/` | 终端第一条报错 |

## 用公式表达一个判断

若一共检查 $n$ 项，第 $i$ 项的结果为 $x_i$，通过记为 $1$，失败记为 $0$。通过率就是：

$$
\mathrm{PassRate} = \frac{1}{n}\sum_{i=1}^{n}x_i, \qquad n > 0.
$$

## 用流程图展示先后顺序

流程图旁的按钮可以切换图形和源码。构建环境没有安装 Playwright Chromium 时，页面会保留 Mermaid 源码。

```mermaid
flowchart LR
  Draft[Markdown] --> Check[Check metadata]
  Check --> Preview[Preview and build]
  Preview --> Publish[Publish]
```

## 交互演示（HTML Demo）

带有 `demo` 标记的 `html` 围栏会以沙箱隔离的可交互视图直接嵌入文章，不影响普通 `html` 代码块的高亮展示。下面是一段普通 HTML 示例：

```html
<figure class="callout-sample">
  <figcaption>普通 html 代码块继续保留语法高亮</figcaption>
</figure>
```

对于简短示例，可以直接内联写法（自动继承当前宣纸 / 苔墨明暗主题与自适应高度）：

```html demo title="卡片圆角与质感微调"
<style>
  .lab-wrap {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    gap: 16px;
    align-items: center;
  }
  .demo-card {
    padding: 18px 20px;
    border: 1px solid var(--blog-border);
    background: var(--blog-card);
    border-radius: 16px;
    box-shadow: 0 12px 28px -12px rgba(27, 29, 26, 0.16);
    transition: border-radius 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  }
  .demo-tag {
    display: inline-block;
    font-family: var(--blog-font-mono);
    font-size: 12px;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--blog-accent-soft);
    color: var(--blog-accent-text);
    margin-bottom: 8px;
  }
  .demo-card h4 {
    margin: 0 0 6px;
    font-size: 16px;
    color: var(--blog-text);
  }
  .demo-card p {
    margin: 0;
    font-size: 13px;
    color: var(--blog-muted);
  }
  .ctrl-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-size: 13px;
  }
  .ctrl-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ctrl-label {
    display: flex;
    justify-content: space-between;
    font-family: var(--blog-font-mono);
    font-size: 12px;
    color: var(--blog-muted);
  }
  .ctrl-item input[type='range'] {
    width: 100%;
    accent-color: var(--blog-accent);
    cursor: pointer;
  }
  .tone-row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .tone-btn {
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--blog-border);
    background: var(--blog-surface);
    color: var(--blog-muted);
    font-size: 12px;
    cursor: pointer;
  }
  .tone-btn.is-active {
    border-color: var(--blog-accent);
    background: var(--blog-accent-soft);
    color: var(--blog-accent-text);
  }
  @media (max-width: 520px) {
    .lab-wrap {
      grid-template-columns: 1fr;
    }
  }
</style>

<div class="lab-wrap">
  <div class="demo-card" id="preview-card">
    <span class="demo-tag" id="preview-tag">radius 16px · warm</span>
    <h4>实时样式实验卡片</h4>
    <p>拖动右侧滑块或切换强调色，感受组件参数与博客明暗主题的联动效果。</p>
  </div>
  <div class="ctrl-panel">
    <label class="ctrl-item">
      <span class="ctrl-label"><span>圆角 (radius)</span><strong id="r-val">16px</strong></span>
      <input id="r-range" type="range" min="4" max="28" step="2" value="16" />
    </label>
    <label class="ctrl-item">
      <span class="ctrl-label"><span>浮影 (elevation)</span><strong id="s-val">16%</strong></span>
      <input id="s-range" type="range" min="0" max="32" step="2" value="16" />
    </label>
    <div class="tone-row" id="tone-row">
      <button type="button" class="tone-btn is-active" data-tone="accent">陶红强调</button>
      <button type="button" class="tone-btn" data-tone="contrast">松绿结构</button>
      <button type="button" class="tone-btn" data-tone="steel">钢蓝技术</button>
    </div>
  </div>
</div>

<script>
  const card = document.getElementById('preview-card');
  const tag = document.getElementById('preview-tag');
  const rRange = document.getElementById('r-range');
  const sRange = document.getElementById('s-range');
  const rVal = document.getElementById('r-val');
  const sVal = document.getElementById('s-val');
  let tone = 'accent';

  const TONES = {
    accent: { fg: 'var(--blog-accent-text)', bg: 'var(--blog-accent-soft)', bd: 'var(--blog-accent)' },
    contrast: { fg: 'var(--blog-contrast)', bg: 'var(--blog-contrast-soft)', bd: 'var(--blog-contrast)' },
    steel: { fg: 'var(--blog-steel)', bg: 'var(--blog-steel-soft)', bd: 'var(--blog-steel)' },
  };

  function syncCard() {
    const r = Number(rRange.value);
    const s = Number(sRange.value);
    const tk = TONES[tone];
    rVal.textContent = r + 'px';
    sVal.textContent = s + '%';
    card.style.borderRadius = r + 'px';
    card.style.borderColor = tk.bd;
    card.style.boxShadow = s > 0 ? `0 ${Math.round(s * 0.7)}px ${Math.round(s * 1.6)}px -8px rgba(27, 29, 26, ${(s / 100).toFixed(2)})` : 'none';
    tag.style.color = tk.fg;
    tag.style.background = tk.bg;
    tag.textContent = `radius ${r}px · ${tone}`;
  }

  rRange.addEventListener('input', syncCard);
  sRange.addEventListener('input', syncCard);
  document.querySelectorAll('.tone-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      tone = btn.dataset.tone;
      document.querySelectorAll('.tone-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      syncCard();
    });
  });
  syncCard();
</script>
```

对于篇幅较长的交互示例，可以把完整 HTML 放在文章同目录的 `./demos/` 子目录中，通过 `src` 引用：

```html demo src="./demos/softmax-demo.html" title="Softmax 温度采样分布" caption="外置 HTML 文件挂载：拖动 Temperature 或增减 Logit 观察概率分布变化"
```
