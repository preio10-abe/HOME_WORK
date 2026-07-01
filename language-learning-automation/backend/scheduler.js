const fs = require('fs');
const path = require('path');
require('dotenv').config();

const db = require('./db');
const { analyzeQuestions, generateHomeworkPrompt } = require('./analyzer');

const REVIEWS_DIR = path.resolve(__dirname, process.env.REVIEWS_DIR || '../reviews');

function todayStr(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function getRecentQuestions(hoursAgo = 24) {
  return new Promise((resolve, reject) => {
    const cutoff = new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
    db.all(
      `SELECT * FROM questions WHERE timestamp >= ? ORDER BY timestamp ASC`,
      [cutoff],
      (err, rows) => {
        if (err) return reject(err);
        resolve(rows);
      }
    );
  });
}

function saveDailyAnalysis(analysisDate, analysis, homeworkPrompt) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO daily_analyses (analysis_date, questions_summary, grammar_points, homework_prompt)
       VALUES (?, ?, ?, ?)`,
      [
        analysisDate,
        JSON.stringify(analysis.questions_summary),
        JSON.stringify(analysis.grammar_points),
        homeworkPrompt,
      ],
      function (err) {
        if (err) return reject(err);
        resolve(this.lastID);
      }
    );
  });
}

function markQuestionsAnalyzed(ids) {
  return new Promise((resolve, reject) => {
    if (ids.length === 0) return resolve();
    const placeholders = ids.map(() => '?').join(',');
    db.run(
      `UPDATE questions SET analysis_status = 'analyzed' WHERE id IN (${placeholders})`,
      ids,
      (err) => {
        if (err) return reject(err);
        resolve();
      }
    );
  });
}

function writeReviewFile(dateStr, homeworkPrompt, analysis) {
  if (!fs.existsSync(REVIEWS_DIR)) {
    fs.mkdirSync(REVIEWS_DIR, { recursive: true });
  }
  const filePath = path.join(REVIEWS_DIR, `review-${dateStr}.txt`);
  const header = [
    `外语学习每日分析报告 - ${dateStr}`,
    `问题总数：${analysis.questions_summary.length}`,
    `涉及语法点：${analysis.grammar_points.join('、') || '无'}`,
    `常见错误模式：${analysis.common_errors.join('、') || '无'}`,
    '',
    '===== 请复制以下内容到 Claude.ai 进行深度讲解 =====',
    '',
  ].join('\n');
  fs.writeFileSync(filePath, header + homeworkPrompt, 'utf-8');
  return filePath;
}

async function runDailyAnalysis() {
  const dateStr = todayStr();
  const questions = await getRecentQuestions(24);

  if (questions.length === 0) {
    console.log(`ℹ️  过去24小时内没有新问题，跳过 ${dateStr} 的分析。`);
    return null;
  }

  const analysis = analyzeQuestions(questions);
  const homeworkPrompt = generateHomeworkPrompt(analysis, dateStr);

  await saveDailyAnalysis(dateStr, analysis, homeworkPrompt);
  await markQuestionsAnalyzed(questions.map((q) => q.id));
  const filePath = writeReviewFile(dateStr, homeworkPrompt, analysis);

  console.log(`✅ 分析完成，请查看 ${path.relative(process.cwd(), filePath)}`);
  return { dateStr, filePath, analysis };
}

module.exports = { runDailyAnalysis };

if (require.main === module) {
  runDailyAnalysis()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ 定时分析任务失败:', err);
      process.exit(1);
    });
}
