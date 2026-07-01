// 监听 claude.ai 页面上新增的用户消息，用关键词规则判断是否为外语问题，
// 若是则通过 background.js 转发给本地后端。
(function () {
  const processed = new Set();

  // Claude.ai 的用户消息 DOM 结构可能随版本调整，这里列出多个候选选择器，
  // 命中任意一个即可，需要时可根据实际页面结构增删。
  const USER_MESSAGE_SELECTORS = [
    '[data-testid="user-message"]',
    'div[data-message-author-role="user"]',
    '.font-user-message',
  ];

  function extractText(el) {
    return (el.innerText || el.textContent || '').trim();
  }

  function findUserMessageNodes(root) {
    const nodes = [];
    USER_MESSAGE_SELECTORS.forEach((sel) => {
      if (root.matches && root.matches(sel)) nodes.push(root);
      root.querySelectorAll?.(sel).forEach((el) => nodes.push(el));
    });
    return nodes;
  }

  function handleCandidateMessage(text) {
    if (!text || processed.has(text)) return;
    processed.add(text);

    if (!window.LLC_KEYWORDS.isLanguageQuestion(text)) return;

    const languageType = window.LLC_KEYWORDS.classifyLanguageType(text);

    chrome.runtime.sendMessage({
      type: 'LLC_NEW_QUESTION',
      payload: {
        question: text,
        timestamp: new Date().toISOString(),
        language_type: languageType,
        source_url: window.location.href,
      },
    });
  }

  function scan(root) {
    findUserMessageNodes(root).forEach((el) => handleCandidateMessage(extractText(el)));
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        scan(node);
      });
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // 首次加载时也扫描一次页面上已存在的消息，避免遗漏刷新前的对话内容。
  scan(document.body);
})();
