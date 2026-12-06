/**
 * mermaid 交互控制器:
 * - 工具排图标钮切换 data-view(图/源码)与复制图源;
 * - 点击图画布或右上角放大按钮触发灯箱放大查看。
 */
export function initMermaidFigures(): void {
  document
    .querySelectorAll<HTMLElement>('.mermaid-figure:not([data-mmd-bound])')
    .forEach((fig) => {
      fig.dataset.mmdBound = '1';

      let hasWideSvg = false;
      fig.querySelectorAll<SVGSVGElement>('.mermaid-canvas svg').forEach((svg) => {
        const vbParts = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? [];
        const vbW = vbParts[2];
        if (vbParts.length >= 4 && Number.isFinite(vbW) && vbW > 500) {
          const minW = Math.min(Math.round(vbW * 0.58), 960);
          svg.style.setProperty('--mmd-min-w', `${minW}px`);
          hasWideSvg = true;
        }
      });
      if (hasWideSvg) {
        fig.dataset.mmdScrollable = '1';
      }

      const openZoom = () => {
        if (fig.dataset.view === 'code') return;
        document.dispatchEvent(
          new CustomEvent('lightbox:open-mermaid', {
            detail: { figure: fig },
          }),
        );
      };

      const canvas = fig.querySelector<HTMLElement>('.mermaid-canvas');
      if (canvas) {
        canvas.setAttribute('role', 'button');
        canvas.setAttribute('tabindex', '0');
        canvas.setAttribute('aria-label', '放大查看流程图');
        canvas.title = '点击放大查看';
        canvas.addEventListener('click', () => {
          if (window.getSelection()?.toString()) return;
          openZoom();
        });
        canvas.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openZoom();
          }
        });
      }

      const zoomBtn = fig.querySelector<HTMLButtonElement>('.mmd-zoom');
      zoomBtn?.addEventListener('click', openZoom);

      const toggle = fig.querySelector<HTMLButtonElement>('.mmd-toggle');
      toggle?.addEventListener('click', () => {
        const toCode = fig.dataset.view !== 'code';
        fig.dataset.view = toCode ? 'code' : 'diagram';
        toggle.setAttribute('aria-pressed', String(toCode));
        toggle.setAttribute('aria-label', toCode ? '切换到图' : '切换到代码');
      });

      const copyBtn = fig.querySelector<HTMLButtonElement>('.mmd-copy');
      copyBtn?.addEventListener('click', async () => {
        const src = fig.querySelector('.mermaid-source code')?.textContent ?? '';
        if (!src) return;
        try {
          await navigator.clipboard.writeText(src);
          copyBtn.classList.add('copied');
          copyBtn.setAttribute('aria-label', '已复制');
          window.setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.setAttribute('aria-label', '复制图源');
          }, 1200);
        } catch {
          copyBtn.title = '复制失败,请手动选择';
        }
      });
    });
}
