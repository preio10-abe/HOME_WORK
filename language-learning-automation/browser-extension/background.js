// 后台 service worker：接收 content-script 捕捉到的问题，转发给本地后端，
// 维护"今天捕捉数量"和"重复提问警告"状态，供 popup 展示。
const API_BASE = 'http://localhost:3000';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

async function resetCounterIfNewDay() {
  const { llcCountDate } = await chrome.storage.local.get('llcCountDate');
  const today = todayStr();
  if (llcCountDate !== today) {
    await chrome.storage.local.set({ llcCountDate: today, llcTodayCount: 0, llcLastWarning: null });
  }
}

async function incrementTodayCount() {
  await resetCounterIfNewDay();
  const { llcTodayCount } = await chrome.storage.local.get('llcTodayCount');
  const next = (llcTodayCount || 0) + 1;
  await chrome.storage.local.set({ llcTodayCount: next });
  chrome.action.setBadgeText({ text: String(next) });
  chrome.action.setBadgeBackgroundColor({ color: '#4A90D9' });
  return next;
}

async function showRepeatWarning(warning) {
  await chrome.storage.local.set({ llcLastWarning: warning });
  chrome.action.setBadgeText({ text: '⚠' });
  chrome.action.setBadgeBackgroundColor({ color: '#D9534F' });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'LLC_NEW_QUESTION') return false;

  (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/add-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message.payload),
      });
      const data = await res.json();

      await incrementTodayCount();

      if (data.repeated_warning) {
        await showRepeatWarning(data.repeated_warning);
      }

      sendResponse({ ok: true, data });
    } catch (err) {
      console.error('LanguageLearningCapture: 无法连接本地后端 (localhost:3000)，请确认 backend 已启动。', err);
      sendResponse({ ok: false, error: String(err) });
    }
  })();

  return true; // 保持消息通道开启以支持异步 sendResponse
});

chrome.runtime.onInstalled.addListener(() => {
  resetCounterIfNewDay();
});
