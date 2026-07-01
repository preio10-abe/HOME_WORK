const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const DB_PATH = path.resolve(__dirname, process.env.DB_PATH || './language-learning.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('❌ 无法打开数据库:', err.message);
    process.exit(1);
  }
});

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp DATETIME NOT NULL,
      language_type TEXT NOT NULL,
      content TEXT NOT NULL,
      hash TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT (datetime('now', 'localtime')),
      analysis_status TEXT NOT NULL DEFAULT 'pending'
    )
  `);

  db.run(`CREATE INDEX IF NOT EXISTS idx_questions_hash ON questions (hash)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_questions_timestamp ON questions (timestamp)`);

  db.run(`
    CREATE TABLE IF NOT EXISTS daily_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_date DATE NOT NULL,
      questions_summary TEXT NOT NULL,
      grammar_points TEXT NOT NULL,
      homework_prompt TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT (datetime('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS repeated_warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      original_question_hash TEXT NOT NULL,
      original_question_date DATE NOT NULL,
      repeated_date DATE NOT NULL,
      warning_shown INTEGER NOT NULL DEFAULT 0
    )
  `);
});

module.exports = db;
