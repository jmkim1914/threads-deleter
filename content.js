let isRunning = false;
let deletedCount = 0;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sendStatus(text, done = false) {
  try { chrome.runtime.sendMessage({ type: 'status', text, done }); } catch(e) {}
}

function isProfilePage() {
  return location.href.includes('threads.com/@');
}

// 체크박스 없는 "더 보기" 버튼만
function getMoreButtons() {
  return Array.from(document.querySelectorAll('svg[aria-label="더 보기"]'))
    .map(svg => svg.closest('[role="button"]'))
    .filter(btn => btn && !btn.parentElement.querySelector('.tdd-cb'));
}

// 플로팅 컨트롤 바
function createControlBar() {
  if (document.getElementById('tdd-control-bar')) return;

  const style = document.createElement('style');
  style.id = 'tdd-style';
  style.textContent = `
    #tdd-control-bar {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99999;
      background: #111;
      color: #fff;
      border-radius: 16px;
      padding: 12px 20px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.4);
      font-family: -apple-system, sans-serif;
      font-size: 14px;
      min-width: 380px;
    }
    #tdd-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    #tdd-count { font-weight: 600; white-space: nowrap; }
    #tdd-buttons { display: flex; gap: 8px; }
    #tdd-buttons button {
      padding: 7px 14px;
      border: none;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    #tdd-select-all, #tdd-deselect-all { background: #444; color: #fff; }
    #tdd-delete-btn { background: #e53935; color: #fff; }
    #tdd-delete-btn:disabled { background: #666; cursor: not-allowed; }
    #tdd-close { background: transparent; color: #aaa; font-size: 16px; padding: 4px 8px; cursor: pointer; }
    .tdd-cb-wrap {
      display: inline-flex;
      align-items: center;
      margin-right: 6px;
      vertical-align: middle;
    }
    .tdd-cb {
      width: 18px;
      height: 18px;
      cursor: pointer;
      accent-color: #e53935;
      flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'tdd-control-bar';
  bar.innerHTML = `
    <div id="tdd-inner">
      <span id="tdd-count">0개 선택됨</span>
      <div id="tdd-buttons">
        <button id="tdd-select-all">전체 선택</button>
        <button id="tdd-deselect-all">전체 해제</button>
        <button id="tdd-delete-btn" disabled>선택 삭제</button>
        <button id="tdd-close">✕</button>
      </div>
    </div>
  `;
  document.body.appendChild(bar);

  document.getElementById('tdd-select-all').addEventListener('click', () => {
    document.querySelectorAll('.tdd-cb').forEach(cb => cb.checked = true);
    updateCount();
  });
  document.getElementById('tdd-deselect-all').addEventListener('click', () => {
    document.querySelectorAll('.tdd-cb').forEach(cb => cb.checked = false);
    updateCount();
  });
  document.getElementById('tdd-delete-btn').addEventListener('click', startDeleting);
  document.getElementById('tdd-close').addEventListener('click', cleanup);
}

function updateCount() {
  const checked = document.querySelectorAll('.tdd-cb:checked').length;
  const countEl = document.getElementById('tdd-count');
  const deleteBtn = document.getElementById('tdd-delete-btn');
  if (countEl) countEl.textContent = `${checked}개 선택됨`;
  if (deleteBtn) deleteBtn.disabled = checked === 0;
}

function injectCheckboxes() {
  getMoreButtons().forEach(moreBtn => {
    const wrap = document.createElement('span');
    wrap.className = 'tdd-cb-wrap';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'tdd-cb';
    cb.addEventListener('change', updateCount);
    cb.addEventListener('click', e => e.stopPropagation());
    wrap.appendChild(cb);
    moreBtn.parentElement.insertBefore(wrap, moreBtn);
  });
}

let observer = null;
function startObserver() {
  if (observer) return;
  observer = new MutationObserver(() => injectCheckboxes());
  observer.observe(document.body, { childList: true, subtree: true });
}

function findDeleteMenuItem() {
  const items = document.querySelectorAll('[role="menuitem"], [role="option"], [role="button"]');
  for (const item of items) {
    if (item.textContent.trim() === '삭제') return item;
  }
  return null;
}

function findConfirmButton() {
  const buttons = document.querySelectorAll('[role="button"], button');
  for (const btn of buttons) {
    const text = btn.textContent.trim();
    if (text === '삭제' || text === '삭제하기') return btn;
  }
  return null;
}

function getMoreBtnFromCheckbox(cb) {
  const wrap = cb.closest('.tdd-cb-wrap');
  if (!wrap) return null;
  return wrap.nextElementSibling;
}

async function deleteOne(moreBtn) {
  moreBtn.click();
  await sleep(700);

  const deleteItem = findDeleteMenuItem();
  if (!deleteItem) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(300);
    return false;
  }

  deleteItem.click();
  await sleep(700);

  const confirmBtn = findConfirmButton();
  if (!confirmBtn) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(300);
    return false;
  }

  confirmBtn.click();
  await sleep(900);
  return true;
}

async function startDeleting() {
  if (isRunning) return;
  isRunning = true;
  deletedCount = 0;

  const checkedBoxes = Array.from(document.querySelectorAll('.tdd-cb:checked'));
  const total = checkedBoxes.length;
  const deleteBtn = document.getElementById('tdd-delete-btn');
  if (deleteBtn) deleteBtn.disabled = true;

  for (let i = 0; i < checkedBoxes.length; i++) {
    if (!isRunning) break;
    const cb = checkedBoxes[i];
    const moreBtn = getMoreBtnFromCheckbox(cb);
    if (!moreBtn) continue;

    const countEl = document.getElementById('tdd-count');
    if (countEl) countEl.textContent = `${i + 1} / ${total} 삭제 중...`;
    sendStatus(`🗑️ ${i + 1} / ${total} 삭제 중...`);

    const success = await deleteOne(moreBtn);
    if (success) deletedCount++;
    await sleep(400);
  }

  isRunning = false;
  document.querySelectorAll('.tdd-cb:checked').forEach(cb => cb.checked = false);
  updateCount();
  const countEl = document.getElementById('tdd-count');
  if (countEl) countEl.textContent = `✅ ${deletedCount}개 삭제 완료`;
  sendStatus(`✅ ${deletedCount}개 삭제 완료.`, true);
  if (deleteBtn) deleteBtn.disabled = true;
}

function cleanup() {
  isRunning = false;
  if (observer) { observer.disconnect(); observer = null; }
  document.querySelectorAll('.tdd-cb-wrap').forEach(el => el.remove());
  document.getElementById('tdd-control-bar')?.remove();
  document.getElementById('tdd-style')?.remove();
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'start') {
    if (!isProfilePage()) {
      sendStatus('❌ 프로필 페이지로 이동 후 다시 시도하세요.', true);
      return;
    }
    createControlBar();
    injectCheckboxes();
    startObserver();
    sendStatus('☑️ 삭제할 게시물을 선택하세요.');
  } else if (msg.action === 'stop') {
    isRunning = false;
    cleanup();
    sendStatus('⏹️ 중지됨', true);
  }
});
