const API_BASE = 'http://localhost:3000';

const el = {
  count: document.getElementById('today-count'),
  warning: document.getElementById('warning-banner'),
  status: document.getElementById('status'),
  list: document.getElementById('question-list'),
  promptBox: document.getElementById('prompt-box'),
  btnToday: document.getElementById('btn-view-today'),
  btnAnalysis: document.getElementById('btn-view-analysis'),
  btnOpenFile: document.getElementById('btn-open-file'),
};

function setStatus(text) {
  el.status.textContent = text || '';
}

async function loadWarning() {
  const { llcLastWarning } = await chrome.storage.local.get('llcLastWarning');
  if (llcLastWarning) {
    el.warning.style.display = 'block';
    el.warning.textContent = `⚠️ 注意：这个问题你在 ${llcLastWarning.original_question_date} 问过了，请先复习之前的讲解！`;
  } else {
    el.warning.style.display = 'none';
  }
}

async function loadTodayCount() {
  try {
    const res = await fetch(`${API_BASE}/api/today-questions`);
    const data = await res.json();
    el.count.textContent = data.count ?? 0;
  } catch (err) {
    setStatus('⚠️ 无法连接本地后端 (localhost:3000)，请确认 backend 已启动');
  }
}

el.btnToday.addEventListener('click', async () => {
  setStatus('加载中...');
  el.promptBox.style.display = 'none';
  try {
    const res = await fetch(`${API_BASE}/api/today-questions`);
    const data = await res.json();
    el.list.innerHTML = '';
    if (data.questions.length === 0) {
      el.list.innerHTML = '<div class="q-item">今天还没有捕捉到问题</div>';
    } else {
      data.questions.forEach((q) => {
        const div = document.createElement('div');
        div.className = 'q-item';
        div.innerHTML = `<span class="tag">${q.language_type}</span>${q.content}`;
        el.list.appendChild(div);
      });
    }
    el.list.style.display = 'block';
    setStatus('');
  } catch (err) {
    setStatus('⚠️ 无法连接本地后端 (localhost:3000)');
  }
});

el.btnAnalysis.addEventListener('click', async () => {
  setStatus('加载中...');
  el.list.style.display = 'none';
  try {
    const res = await fetch(`${API_BASE}/api/latest-analysis`);
    const data = await res.json();
    if (!data.analysis) {
      el.promptBox.textContent = '暂无分析结果，等待每晚23点定时任务生成，或手动运行 node scheduler.js';
      el.promptBox.style.display = 'block';
      setStatus('');
      return;
    }
    el.promptBox.textContent = data.analysis.homework_prompt;
    el.promptBox.style.display = 'block';

    try {
      await navigator.clipboard.writeText(data.analysis.homework_prompt);
      setStatus(`✅ 已复制 ${data.analysis.analysis_date} 的讲解 Prompt，可直接粘贴到 Claude.ai`);
    } catch {
      setStatus('已加载，但自动复制失败，请手动选中文本复制');
    }
  } catch (err) {
    setStatus('⚠️ 无法连接本地后端 (localhost:3000)');
  }
});

el.btnOpenFile.addEventListener('click', async () => {
  setStatus('加载中...');
  try {
    const res = await fetch(`${API_BASE}/api/latest-analysis`);
    const data = await res.json();
    if (!data.analysis) {
      setStatus('暂无分析结果，无法打开文件');
      return;
    }
    const fileUrl = 'file://' + data.analysis.file_path;
    try {
      await chrome.tabs.create({ url: fileUrl });
      setStatus('');
    } catch (err) {
      setStatus(`无法直接打开，请手动打开文件：${data.analysis.file_path}`);
    }
  } catch (err) {
    setStatus('⚠️ 无法连接本地后端 (localhost:3000)');
  }
});

loadWarning();
loadTodayCount();
