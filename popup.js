const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const status = document.getElementById('status');

function setStatus(msg) {
  status.textContent = msg;
}

startBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab.url || '';

  if (!url.includes('threads.com/@')) {
    setStatus('❌ 프로필 페이지에서 실행하세요.');
    return;
  }

  startBtn.disabled = true;
  setStatus('🔄 삭제 중...');

  chrome.tabs.sendMessage(tab.id, { action: 'start' }, (res) => {
    if (chrome.runtime.lastError) {
      setStatus('❌ 페이지를 새로고침 후 다시 시도하세요.');
      startBtn.disabled = false;
    }
  });
});

stopBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'stop' });
  setStatus('⏹️ 중지됨');
  startBtn.disabled = false;
});

// content.js로부터 상태 업데이트 수신
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'status') {
    setStatus(msg.text);
    if (msg.done) startBtn.disabled = false;
  }
});
