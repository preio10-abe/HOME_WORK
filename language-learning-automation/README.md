# 外语学习自动化系统 (Language Learning Automation)

完全本地运行、零成本的外语学习闭环工具。捕捉你在 Claude.ai 上问过的外语问题，
每晚自动生成一份"深度讲解 Prompt"，让你复制回 Claude.ai 获得系统化讲解和作业，
并在你一周内重复提问同一个问题时主动提醒你先复习。

## 系统流程

1. 你在 [claude.ai](https://claude.ai) 上提问外语问题
2. 浏览器扩展 `LanguageLearningCapture` 通过 `MutationObserver` 监听页面，
   用关键词规则判断是否为外语问题，命中后自动 POST 到本地后端 `localhost:3000`
3. 后端将问题存入本地 SQLite 数据库 (`backend/language-learning.db`)
4. 每晚 23:00（可配置），`node-cron` 定时任务自动：
   - 拉取过去 24 小时的新问题
   - 提取语法点、总结常见错误
   - 生成一份"讲解 Prompt"
   - 写入 `reviews/review-YYYY-MM-DD.txt`
5. 你复制 Prompt 到 Claude.ai，得到讲解 + 作业，可自行保存
6. 若一周内重复问同一个问题（按内容前 50 字符判断），扩展会在 popup 弹出警告

所有数据都存储在你本机的 SQLite 文件中，不上传任何第三方服务器。

## 项目结构

```
language-learning-automation/
├── browser-extension/       # Chrome/Edge MV3 扩展
│   ├── manifest.json
│   ├── content-script.js    # 监听 claude.ai 页面，检测外语问题
│   ├── background.js        # service worker，转发问题给后端
│   ├── popup.html / popup.js
│   ├── keywords.js          # 关键词规则配置
│   └── icon.png
├── backend/                 # Node.js + Express 后端
│   ├── server.js            # Express 主入口，含 API + 定时任务注册
│   ├── db.js                # SQLite 初始化（建表）
│   ├── scheduler.js         # 每日分析逻辑（可单独运行）
│   ├── analyzer.js          # 语法点提取 / 常见错误 / Prompt 生成
│   ├── package.json
│   └── .env.example
├── reviews/                 # 自动生成的分析报告（review-YYYY-MM-DD.txt）
└── README.md
```

## 一、安装并启动后端

```bash
cd language-learning-automation/backend
npm install
cp .env.example .env   # 按需修改端口 / cron 时间 / 重复检测窗口
npm start               # 等价于 node server.js
```

启动后会看到：

```
🚀 语言学习自动化后端已启动: http://localhost:3000
🕐 已设置定时任务，cron 表达式: 0 23 * * *
```

后端会常驻运行（建议用 `pm2`、`forever` 或系统的进程管理工具保活，
这样每晚 23:00 的定时任务才能持续触发）。SQLite 数据库文件
`backend/language-learning.db` 会在首次启动时自动创建，包含三张表：

- `questions`：捕捉到的每一条外语问题
- `daily_analyses`：每日分析结果与生成的讲解 Prompt
- `repeated_warnings`：重复提问记录

### 环境变量说明 (`backend/.env`)

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | 后端监听端口 |
| `DB_PATH` | `./language-learning.db` | SQLite 文件路径 |
| `ANALYSIS_CRON` | `0 23 * * *` | 每日分析触发时间（cron 表达式，服务器本地时区） |
| `REVIEWS_DIR` | `../reviews` | 分析报告输出目录 |
| `REPEAT_WINDOW_DAYS` | `7` | 重复提问检测的时间窗口（天） |

### API 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/add-question` | 浏览器扩展捕捉到问题后调用，body: `{ question, timestamp, language_type, source_url }`。若命中重复提问会在响应中带上 `repeated_warning` |
| GET | `/api/today-questions` | 返回今天捕捉的所有问题 |
| GET | `/api/latest-analysis` | 返回最近一次每日分析结果（含 `homework_prompt` 和报告文件路径） |
| GET | `/api/repeated-check?question_content=xxx` | 检查该问题内容过去 N 天内是否问过 |

### 手动触发一次分析（不必等到 23 点）

```bash
cd language-learning-automation/backend
node scheduler.js
```

运行后会在 `reviews/review-YYYY-MM-DD.txt` 生成报告，并在 console 打印：

```
✅ 分析完成，请查看 reviews/review-2026-07-01.txt
```

## 二、安装浏览器扩展

以 Chrome / Edge（Chromium 内核，支持 Manifest V3）为例：

1. 打开 `chrome://extensions`
2. 打开右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择 `language-learning-automation/browser-extension` 目录
4. 确认扩展 `LanguageLearningCapture` 已启用
5. （可选）如果你想使用 popup 中的"打开 review 文件"按钮，需要在扩展详情页
   打开「允许访问文件网址 (Allow access to file URLs)」开关 —— 这是 Chrome
   出于安全考虑的强制手动授权，无法通过代码自动开启

之后正常在 `claude.ai` 上提问即可，扩展会在后台自动检测并上报外语问题。

### Popup 功能

点击工具栏图标打开 popup：

- 顶部显示「今天捕捉了 N 个问题」
- 如果检测到你在过去 7 天内问过同样的问题，会显示红色警告条
- 「查看今日问题」：展示今天捕捉到的所有问题列表
- 「查看最新分析 / 复制讲解 Prompt」：拉取最近一次的分析结果，自动复制
  讲解 Prompt 到剪贴板，可直接粘贴到 Claude.ai
- 「打开 review 文件」：尝试直接打开对应的 `review-YYYY-MM-DD.txt`
  （需要上面提到的「允许访问文件网址」权限；若打开失败会显示文件的
  绝对路径供你手动打开）

### 关键词检测规则

`browser-extension/keywords.js` 中维护了触发捕捉的关键词列表
（日语、英文、翻译、语法、敬语、发音、词汇、中文、口语、正式、表达、
怎么说、怎么写 等），以及用于粗略分类语言类型（日语 / 英语 / 其他）的
提示词。可按需自行增删。

> **注意**：`content-script.js` 中识别用户消息节点使用了几个候选
> CSS 选择器（如 `[data-testid="user-message"]`）。Claude.ai 的页面
> DOM 结构可能会随版本更新变化，如果发现扩展不再捕捉到新问题，
> 可以打开浏览器开发者工具检查当前用户消息元素的实际选择器，
> 并更新 `USER_MESSAGE_SELECTORS` 数组。

## 三、日常使用流程

1. 正常在 claude.ai 提问外语问题（扩展自动在后台捕捉，无需手动操作）
2. 每晚 23:00（需要后端保持运行），系统自动分析过去 24 小时的问题，
   生成 `reviews/review-YYYY-MM-DD.txt`
3. 打开扩展 popup，点击「查看最新分析 / 复制讲解 Prompt」，Prompt 会
   自动复制到剪贴板
4. 粘贴到 Claude.ai 新对话，让 Claude 逐题讲解、提取语法点、出作业题、
   总结常见错误、给出记忆建议
5. 若一周内又问了同样的问题，popup 会提醒你先复习之前的讲解

## 四、重复问题检测原理

- 每条问题存入数据库时，会对内容的**前 50 个字符**做 SHA-256 哈希
- 扩展每次上报新问题时，后端会用同样的哈希在 `REPEAT_WINDOW_DAYS`
  （默认 7 天）内查找是否已存在相同哈希的问题
- 若找到，会：
  - 在 `/api/add-question` 的响应中返回 `repeated_warning`
    （包含原问题日期和内容）
  - 在 `repeated_warnings` 表中留档
  - 扩展收到响应后在 popup 显示警告条

## 五、隐私说明

- 所有数据只存储在你本机的 `backend/language-learning.db` 文件中
- 扩展只会把疑似"外语问题"的文本发送到 `http://localhost:3000`，
  不会发送到任何第三方服务器
- 关闭后端进程后，扩展仍会尝试上报（会在控制台报连接失败），
  但不影响你正常使用 claude.ai
