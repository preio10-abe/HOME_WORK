const crypto = require('crypto');

// 用于从问题内容中提取语法点的关键词规则。
// 每一类语言维护一份"关键词 -> 语法点标签"的映射，只要问题内容命中关键词就记为该语法点。
const GRAMMAR_RULES = {
  日语: [
    { pattern: /敬语|です|ます|尊敬语|谦让语/, point: '敬语（敬体/谦让语）' },
    { pattern: /て形|て形|连用形|接续/, point: '动词变形与接续' },
    { pattern: /时态|过去式|た形|现在时/, point: '时态表达' },
    { pattern: /助词|は|が|を|に|で/, point: '助词用法' },
    { pattern: /敬体|礼貌|口语|随便/, point: '语体（敬体/常体）差异' },
    { pattern: /发音|音调|读法|假名/, point: '发音与读法' },
    { pattern: /词汇|单词|意思/, point: '词汇辨析' },
  ],
  英语: [
    { pattern: /时态|过去式|现在完成|进行时/, point: '时态（Tense）' },
    { pattern: /语法|从句|定语从句|状语从句/, point: '从句结构' },
    { pattern: /介词|preposition/i, point: '介词用法' },
    { pattern: /正式|formal|口语|casual/i, point: '正式/非正式语域（Register）' },
    { pattern: /发音|pronunciation|音标/i, point: '发音' },
    { pattern: /词汇|单词|vocabulary|表达/i, point: '词汇/表达辨析' },
    { pattern: /翻译|怎么说|怎么写|how to say/i, point: '中英转换表达' },
  ],
  其他: [
    { pattern: /语法/, point: '语法结构' },
    { pattern: /发音/, point: '发音' },
    { pattern: /词汇|单词/, point: '词汇辨析' },
    { pattern: /翻译|怎么说|怎么写/, point: '翻译表达' },
  ],
};

// 基于问题类型的常见错误预设，用于给出"常见错误模式"提示。
const COMMON_ERROR_PRESETS = {
  日语: [
    { pattern: /敬语|です|ます/, error: '敬语等级混用（敬体与常体混杂使用）' },
    { pattern: /助词|は|が|を|に|で/, error: '助词选择错误（如は/が混淆、に/で混淆）' },
    { pattern: /て形|时态|た形/, error: '动词变形错误或时态误用' },
    { pattern: /发音|音调/, error: '声调/长音短音混淆' },
  ],
  英语: [
    { pattern: /时态/, error: '时态误用（如完成时与一般过去时混淆）' },
    { pattern: /介词/, error: '介词搭配错误' },
    { pattern: /正式|formal/i, error: '正式与非正式语域混用' },
    { pattern: /翻译|怎么说/, error: '中式英语直译（Chinglish）' },
  ],
  其他: [
    { pattern: /.*/, error: '母语负迁移导致的直译表达' },
  ],
};

function hashQuestion(content) {
  const prefix = String(content || '').slice(0, 50);
  return crypto.createHash('sha256').update(prefix).digest('hex');
}

function extractGrammarPoints(content, languageType) {
  const rules = GRAMMAR_RULES[languageType] || GRAMMAR_RULES['其他'];
  const points = new Set();
  for (const rule of rules) {
    if (rule.pattern.test(content)) {
      points.add(rule.point);
    }
  }
  return Array.from(points);
}

function analyzeCommonErrors(content, languageType) {
  const presets = COMMON_ERROR_PRESETS[languageType] || COMMON_ERROR_PRESETS['其他'];
  const errors = new Set();
  for (const preset of presets) {
    if (preset.pattern.test(content)) {
      errors.add(preset.error);
    }
  }
  return Array.from(errors);
}

/**
 * 分析一批问题，生成结构化结果：按语言分类、每题的语法点/常见错误、全局汇总。
 */
function analyzeQuestions(questions) {
  const byLanguage = {};
  const grammarPointsSet = new Set();
  const commonErrorsSet = new Set();

  const perQuestion = questions.map((q) => {
    const grammarPoints = extractGrammarPoints(q.content, q.language_type);
    const commonErrors = analyzeCommonErrors(q.content, q.language_type);

    grammarPoints.forEach((p) => grammarPointsSet.add(p));
    commonErrors.forEach((e) => commonErrorsSet.add(e));

    byLanguage[q.language_type] = byLanguage[q.language_type] || [];
    byLanguage[q.language_type].push(q.content);

    return {
      id: q.id,
      content: q.content,
      language_type: q.language_type,
      timestamp: q.timestamp,
      grammar_points: grammarPoints,
      common_errors: commonErrors,
    };
  });

  return {
    questions_summary: perQuestion,
    by_language: byLanguage,
    grammar_points: Array.from(grammarPointsSet),
    common_errors: Array.from(commonErrorsSet),
  };
}

/**
 * 根据分析结果生成可直接复制到 Claude.ai 的深度讲解 prompt。
 */
function generateHomeworkPrompt(analysis, dateStr) {
  const lines = [];
  lines.push(`我昨天（${dateStr}）问了这些外语问题：`);
  lines.push('');
  analysis.questions_summary.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.language_type}] ${q.content}`);
  });
  lines.push('');
  lines.push('请你根据这些问题：');
  lines.push('');
  lines.push('1. 逐个讲解');
  lines.push('2. 提取关键语法点');
  lines.push('3. 针对每个语法点出2-3道相似的作业题');
  lines.push('4. 总结常见错误模式');
  lines.push('5. 给出记忆建议');
  lines.push('');
  if (analysis.grammar_points.length > 0) {
    lines.push(`（系统初步识别到的语法点：${analysis.grammar_points.join('、')}）`);
  }
  if (analysis.common_errors.length > 0) {
    lines.push(`（系统初步识别到的常见错误模式：${analysis.common_errors.join('、')}）`);
  }
  return lines.join('\n');
}

module.exports = {
  hashQuestion,
  extractGrammarPoints,
  analyzeCommonErrors,
  analyzeQuestions,
  generateHomeworkPrompt,
};
