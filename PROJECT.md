# IELTS Learning Lab 项目交接

IELTS Learning Lab V3.1 是个人雅思阅读学习平台。使用剑桥雅思真题，每天完成一篇阅读，再结合订正、精读和词汇复习。当前先把剑桥 13 的阅读练习打磨成熟。

- [GitHub 仓库](https://github.com/sliang0816/ielts-lab)
- [GitHub Pages 学习入口](https://sliang0816.github.io/ielts-lab/)
- 开发与 GitHub Pages 发布均使用 `main`。

## 本地开发

用 VS Code 打开仓库根目录，执行以下命令，以 HTTP 加载静态页面和同源数据。

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

浏览器访问 <http://127.0.0.1:8080/>。macOS 上可使用 `python3`。新设备可以用 `git clone https://github.com/sliang0816/ielts-lab.git` 获取项目。开发前查看 `git status` 并更新 `main`。本地验证通过后推送 `main`，等待 GitHub Pages 部署成功，再检查线上页面。推送前同步远端 main。学习数据使用独立的私有仓库。

## 架构与数据

浏览器从同源 JSON 加载练习资料，将草稿、学习记录和词汇缓存写入 LocalStorage。在线版通过 GitHub 登录后的 Worker 会话和 GitHub Contents API 合并学习记录。PDF.js 负责原版查看和文本提取，DeepSeek 负责在线语境词义。脚本按 `index.html` 中的顺序加载，多个脚本会包装已有的渲染及批改入口。

| 文件或目录 | 职责 |
| --- | --- |
| `index.html` | 页面、样式、计时、答题草稿、基础评分、历史和存储 |
| `enhancements.js` | PDF.js、原文提取、通用 AI 工具及词汇复习 |
| `cambridge13-ui.js`、`library.js` | 教材索引、PDF 页码导航、评分 |
| `text-reader.js`、`exam-ui.js` | 文章和题目、折叠译文、词汇弹窗、逐题解析、题号导航、DeepSeek 设置 |
| `auto-sync.js` | 本地保存后的延迟同步、远端合并、冲突重试 |
| `sync-worker.mjs` | GitHub 登录、会话验证及私有学习仓库读写 |
| `materials/` | Cambridge IELTS 13、14、15 PDF |
| `data/catalog.json`、`data/cambridge*.js` | 教材目录、PDF 页码、答案索引 |
| `data/parsed/`、`data/translations/`、`data/analysis/` | 结构化原文与题目、中文译文、精读及词汇和逐题解析 |
| 私有仓库的 `data/state.json` | 学习记录、词汇与复习状态、生成的译文及解析 |
| `vocabulary.js`、`word-forms.js` | 分页、搜索、闪卡、拼写复习及旧词形迁移 |

文章文件名使用 `book-test-passage.json`。例如 `13-1-1.json` 对应 Cambridge IELTS 13 Test 1 Passage 1。资料以教材标识和 PDF 的 `sourceBlob` 校验。页面刷新后会向同源重新验证结构化原文。原有下载缓存可在加载失败时使用，旧版已导入的内容依然可以读取。

## 当前学习流程

本地版默认打开剑桥 14 阅读题库。它按四套 Test 列出 12 篇文章，可按进度筛选，从题库进入练习或查看最近一次详解。阅读题库也可以切换到剑桥 13 或 15。

1. 选择教材、Test 和 Passage。在桌面用左右两个滚动区练习，窄屏按上下顺序阅读。可切换到原版 PDF 核对扫描文字和题型。
2. 中文段落译文和题目译文默认折叠，支持逐项或全部打开。缺失的段落译文首次展开时由 DeepSeek 生成，并按原文保存在当前浏览器。原文改动后会重新生成。重点词汇用可关闭的虚线下划线标记，保留原始英文。
3. 双击单词或选中短语，优先从文章词库和已有查询缓存取释义。浮窗显示音节拼写、英式音标、词性、中文释义、例句及译文、搭配和同义词。收藏词在原文中用实线下划线标记，重点词用点线标记。「阅读工具」可查看原版 PDF 或切换词汇下划线。
4. 完成后提交批改，逐题查看正确、错误或未作答状态。提交或打开详解时优先使用已有解析，缺失项由 DeepSeek 补齐，写入本地缓存和私有同步数据。生成的引文须能在原文中找到才显示证据和段落定位。改答后重新提交可继续复用解析。
5. Vocabulary 默认看释义或例句填空手打拼写，也可切换闪卡。每轮最多 10 词，拼错或忘记的词在轮末回练一次。首遍作答决定间隔，答对使用 1、3、7、14、30 天，答错 10 分钟后到期。没有到期词时可随时练习，练习结果仅计入当轮小结。

剑桥 13 首篇第 1–7 题使用原版的两列表格。剑桥 14 的笔记、摘要和句子填空会在题干中提供输入框，判断题和单选题用单选控件，限选两项的题组用复选框，标题及信息匹配题用下拉框。提交后可筛选错题及未答题，并从已整理的解析跳到原文。手机端用「Passage」「Questions」切换两个区域。

## DeepSeek 和 GitHub 同步

### GitHub 登录接入

`sync-worker.mjs` 提供登录和私有仓库同步。部署时，将 GitHub OAuth App 的 Callback URL 设为 Worker 公网地址加 `/callback`，OAuth App 仅用于识别账号。Worker 的 `APP_URL` 设为 `https://sliang0816.github.io/ielts-lab/`，`OWNER_GITHUB_ID` 设为 GitHub 账号的数字 ID。通过 Worker 的 Secrets 配置 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、至少 32 字节随机生成的 `SESSION_SECRET`，以及仅授权私有学习仓库 Contents 读写的 `STUDY_REPO_TOKEN`。

```powershell
npx.cmd --yes wrangler@4 login --device --browser=false --use-keyring --scopes account:read user:read workers:write workers_scripts:write
npx.cmd --yes wrangler@4 deploy
```

设备授权接口返回 403 时，可去掉 `--device` 改用浏览器授权。浏览器需在 Wrangler 所在电脑打开授权链接，完成后会返回本机 `localhost:8976`。

从第一次部署的输出取得 Worker HTTPS 地址。创建 GitHub OAuth App 后，在该 Worker 的 **Settings → Variables and Secrets** 录入四项配置。仓库 Token 通过 GitHub Fine-grained tokens 创建，资源所有者选 `sliang0816`，只选择 `ielts-lab-study`，权限为 **Contents → Read and write**。所有密钥填在 Worker 后台。

当前 Worker 地址为 `https://ielts-lab-sync.ielts-lab.workers.dev`，OAuth 回调地址为 `https://ielts-lab-sync.ielts-lab.workers.dev/callback`。

线上 `index.html` 的 `study-sync-service` 元标签指定 Worker 地址。只读预检确认 Worker 能读取私有学习仓库后，再发布这一地址并用实际账号登录验收。本地开发可清空该元标签启用独立的旧版同步调试界面。

- 词汇查询走 `https://api.deepseek.com/chat/completions`，模型为 `deepseek-flash`，使用 JSON 输出和 `thinking.type: disabled`。词义对象保存 `word`、`syllables`、`uk`、`us`、`pos`、`meaning`、`example`、`translation`、`collocation`、`synonym`。查询缓存按文章、词或短语及语境保存。
- Settings 中可测试连接、选择记住密钥或清除本机密钥。浏览器记住凭据时使用 LocalStorage 明文保存。源码、学习数据和备份只能包含业务数据。
- 同步格式为 `{version: 1, drafts: {}, words: {}, history: {}, lookupCache: {}, paragraphTranslations: {}, reviewAnalysis: {}}`。草稿包含答案、用时和笔记，历史包含评分及错题，生词记录包含复习状态。
- 登录 GitHub 后自动恢复，修改约 4.5 秒后提交，交卷立即同步。打开页面、恢复连接或返回页面时会安排读取和合并。同步失败保留本地记录并重试。
- 同步目标为私有仓库 sliang0816/ielts-lab-study，沿用 Contents API。合并按草稿时间与记录 ID 进行。公开应用仓库中的旧同步文件为历史数据。

## 教材进度

| 剑桥 13 阅读 | 进度 |
| --- | --- |
| 结构化文章和题目 | 12 篇，160 题 |
| 官方答案 | 160 题，已对照扫描 PDF 第 120、122、124、126 页 |
| 段落、题组及题目中文译文 | 1 篇，7 段，2 组，13 题 |
| 逐题解析、重点词汇 | 1 篇，13 题，12 个词条 |
| 完整校对标记 | 0 篇，首篇已核对原版并修正一处 OCR 拼写及补齐题组说明 |

剑桥 13 首篇为 **Case Study: Tourism New Zealand website**。原文与题目位于扫描 PDF 第 17 至 20 页。其余 11 篇的 OCR 文字、题目排版、译文和解析仍需完成或复核。

剑桥 14 的本地 PDF 文字层已整理为 12 篇、160 题，全部答案已对照 PDF 第 120、122、124、126 页。首篇 **The importance of children’s play** 已核对原文和题组，并提供译文、13 题解析和原文定位。其余 11 篇保留 PDF 识别文字，部分断词、拼写和排版仍需核对，具体状态收在「资料来源」。剑桥 15 可使用已有 PDF、页码索引及内置评分。

## 首轮 P0 检查

2026 年 11 月 26 日在本地 Chrome 运行。12 篇文章和 160 题均能显示，未出现未捕获的 JavaScript 异常。首篇验证了双栏与窄屏排版、PDF 切换、译文、浮窗与音节、收藏和复习、进度导航、批改、改答重批、原文定位和刷新恢复。修复了判断题选项未触发进度与解析刷新、旧题号范围覆盖草稿和结构化文章缓存挡住更新的问题。剑桥 13 全部官方答案与结构化数据一致。

DeepSeek 的跨域预检对本地及 Pages 来源均返回允许，成功查询通过浏览器模拟响应验证，密钥刷新恢复和清除也已验证。Chrome 实际读取 GitHub 公开文件返回 200。模拟接口验证了旧格式合并、首次创建、手动同步、延迟自动同步、409 冲突重试，以及离线保存后重新联网自动上传。真实 DeepSeek 鉴权及生产授权写入仍待使用有效凭据验证。

## 后续顺序

1. 完善首篇的真题交互，优先还原表格与判断题控件，复核证据和释义。
2. 按需拆分样式和脚本，统一渲染及评分入口，控制全局函数覆盖。
3. 扩展生词搜索、筛选、编辑、去重及复习。
4. 补齐剑桥 13 其余 11 篇的译文、词汇、长难句和 147 题解析。
5. 增加三篇连续作答的 60 分钟考试模式，支持标记题目和文本高亮。练习模式提供译文和查词，考试模式在交卷前关闭这些辅助。
6. 扩展剑桥 14、15 及其他真题教材。
