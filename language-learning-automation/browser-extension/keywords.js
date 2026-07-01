// 外语问题检测关键词与语言分类规则。
// 在 content-script.js（浏览器环境）和单元测试（Node 环境）中都会用到，
// 因此同时挂到 window 和 module.exports 上。

const LANGUAGE_KEYWORDS = [
  '日语', '日文', '英文', '英语', '翻译', '语法', '敬语', '发音',
  '词汇', '中文', '口语', '正式', '表达', '怎么说', '怎么写',
  '地道', '语感', '单词', '句子怎么',
];

const JAPANESE_HINTS = ['日语', '日文', '敬语', '假名', '平假名', '片假名', 'です', 'ます'];
const ENGLISH_HINTS = ['英语', '英文', 'english', 'grammar'];

function isLanguageQuestion(text) {
  if (!text) return false;
  return LANGUAGE_KEYWORDS.some((kw) => text.includes(kw));
}

function classifyLanguageType(text) {
  if (!text) return '其他';
  const lower = text.toLowerCase();
  if (JAPANESE_HINTS.some((kw) => text.includes(kw))) return '日语';
  if (ENGLISH_HINTS.some((kw) => lower.includes(kw))) return '英语';
  return '其他';
}

if (typeof window !== 'undefined') {
  window.LLC_KEYWORDS = { isLanguageQuestion, classifyLanguageType, LANGUAGE_KEYWORDS };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { isLanguageQuestion, classifyLanguageType, LANGUAGE_KEYWORDS };
}
