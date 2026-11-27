/* Fallback stub when policy-simulator.js is not bundled in static deploy */
function createPolicySimulator(container, getSnapshot) {
  function renderPlaceholder() {
    if (!container) return;
    const snap = typeof getSnapshot === 'function' ? getSnapshot() : null;
    const title = snap && snap.label ? snap.label : '';
    container.replaceChildren();
    const h2 = document.createElement('h2');
    h2.textContent = '保單價值模擬';
    const p = document.createElement('p');
    p.className = 'sub';
    p.textContent = '目前尚未載入 policy-simulator.js 模擬模組，主頁、基金與資料、貸款與門檻分頁皆可正常使用。日後補上 policy-simulator.js 重新部署即可啟用此分頁。';
    container.append(h2, p);
    if (title) {
      const meta = document.createElement('p');
      meta.className = 'sub';
      meta.textContent = '目前檢視保單：' + title;
      container.append(meta);
    }
  }
  renderPlaceholder();
  return {
    reset: renderPlaceholder,
    render: renderPlaceholder
  };
}
