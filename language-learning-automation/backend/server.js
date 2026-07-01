const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const path = require('path');
require('dotenv').config();

const db = require('./db');
const { hashQuestion } = require('./analyzer');
const { runDailyAnalysis } = require('./scheduler');

const app = express();
const PORT = process.env.PORT || 3000;
const REPEAT_WINDOW_DAYS = Number(process.env.REPEAT_WINDOW_DAYS || 7);
const REVIEWS_DIR = path.resolve(__dirname, process.env.REVIEWS_DIR || '../reviews');

app.use(cors());
app.use(express.json());

function todayStr(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/**
 * 查询过去 REPEAT_WINDOW_DAYS 天内、hash 相同的最早一条问题记录。
 */
function findRepeatedQuestion(hash, excludeId = null) {
  return new Promise((resolve, reject) => {
    const cutoff = new Date(Date.now() - REPEAT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const params = [hash, cutoff];
    let sql = `SELECT * FROM questions WHERE hash = ? AND timestamp >= ?`;
    if (excludeId) {
      sql += ` AND id != ?`;
      params.push(excludeId);
    }
    sql += ` ORDER BY timestamp ASC LIMIT 1`;
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

// POST /api/add-question - 浏览器扩展捕捉到问题后调用
app.post('/api/add-question', async (req, res) => {
  try {
    const { question, timestamp, language_type, source_url } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'question 不能为空' });
    }

    const ts = timestamp || new Date().toISOString();
    const langType = language_type || '其他';
    const hash = hashQuestion(question);

    const repeated = await findRepeatedQuestion(hash);

    const insertedId = await new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO questions (timestamp, language_type, content, hash, analysis_status)
         VALUES (?, ?, ?, ?, 'pending')`,
        [ts, langType, question, hash],
        function (err) {
          if (err) return reject(err);
          resolve(this.lastID);
        }
      );
    });

    let repeatedWarning = null;
    if (repeated) {
      const originalDate = repeated.timestamp.slice(0, 10);
      const today = todayStr();
      repeatedWarning = {
        original_question_date: originalDate,
        original_question: repeated.content,
      };

      await new Promise((resolve, reject) => {
        db.run(
          `INSERT INTO repeated_warnings (original_question_hash, original_question_date, repeated_date, warning_shown)
           VALUES (?, ?, ?, 0)`,
          [hash, originalDate, today],
          (err) => (err ? reject(err) : resolve())
        );
      });
    }

    res.json({
      success: true,
      id: insertedId,
      source_url: source_url || null,
      repeated_warning: repeatedWarning,
    });
  } catch (err) {
    console.error('POST /api/add-question 失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// GET /api/today-questions - 返回今天捕捉的所有问题
app.get('/api/today-questions', (req, res) => {
  const today = todayStr();
  db.all(
    `SELECT * FROM questions WHERE timestamp LIKE ? ORDER BY timestamp DESC`,
    [`${today}%`],
    (err, rows) => {
      if (err) {
        console.error('GET /api/today-questions 失败:', err);
        return res.status(500).json({ error: '服务器内部错误' });
      }
      res.json({ date: today, count: rows.length, questions: rows });
    }
  );
});

// GET /api/latest-analysis - 返回最新一次的分析结果
app.get('/api/latest-analysis', (req, res) => {
  db.get(
    `SELECT * FROM daily_analyses ORDER BY analysis_date DESC, id DESC LIMIT 1`,
    [],
    (err, row) => {
      if (err) {
        console.error('GET /api/latest-analysis 失败:', err);
        return res.status(500).json({ error: '服务器内部错误' });
      }
      if (!row) {
        return res.json({ analysis: null });
      }
      res.json({
        analysis: {
          ...row,
          questions_summary: JSON.parse(row.questions_summary),
          grammar_points: JSON.parse(row.grammar_points),
          file_path: path.join(REVIEWS_DIR, `review-${row.analysis_date}.txt`),
        },
      });
    }
  );
});

// GET /api/repeated-check?question_content=xxx - 检查该问题过去7天内是否问过
app.get('/api/repeated-check', async (req, res) => {
  try {
    const content = req.query.question_content;
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'question_content 不能为空' });
    }
    const hash = hashQuestion(content);
    const repeated = await findRepeatedQuestion(hash);

    if (!repeated) {
      return res.json({ repeated: false });
    }

    res.json({
      repeated: true,
      original_question_date: repeated.timestamp.slice(0, 10),
      original_question: repeated.content,
    });
  } catch (err) {
    console.error('GET /api/repeated-check 失败:', err);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 语言学习自动化后端已启动: http://localhost:${PORT}`);

  const cronExpr = process.env.ANALYSIS_CRON || '0 23 * * *';
  cron.schedule(cronExpr, () => {
    console.log(`⏰ 触发每日分析任务 (${new Date().toISOString()})`);
    runDailyAnalysis().catch((err) => console.error('❌ 定时分析任务失败:', err));
  });
  console.log(`🕐 已设置定时任务，cron 表达式: ${cronExpr}`);
});
