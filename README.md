# 🎙️ Agent Team — 多代理人協作與辯論框架

利用 **Cursor Cloud Agents API** 驅動的多代理人會議系統。靈感來自 Claude Code 的 `agent-discuss` / `agent-work` 技能，支援群聊+私聊混合通訊、Team Lead 會議主持、使用者即時介入。

---

## ✨ 核心特色

| 特色 | 說明 |
|------|------|
| 🧑‍💻 **角色隔離** | 每個代理人擁有獨立人格、專業領域與記憶，確保真正獨立的觀點 |
| 💬 **混合通訊** | 公開頻道群聊 + 代理人間私聊 + 使用者私訊，完整的溝通模型 |
| 🎙️ **智慧主持** | Team Lead 作為會議主持人——旁聽、偵測偏題/死循環、判斷共識、產出總結 |
| 🔄 **動態選角** | Team Lead 根據議題自動從 10 個內建角色中挑選最佳陣容 |
| 🎯 **五種模式** | `debate`（辯論）/ `review`（審查）/ `brainstorm`（腦暴）/ `interview`（訪談）/ `freeform`（自由） |

## 📐 架構

```
src/
├── providers/          # LLM 後端抽象層
│   ├── types.ts              # LLMProvider 介面定義
│   ├── cursor-cloud.ts       # Cursor Cloud Agents API 實作
│   ├── mock.ts               # 測試用 Mock Provider
│   └── index.ts              # Provider 工廠
├── core/               # 會議引擎核心
│   ├── types.ts              # 頻道、行為、階段、事件型別
│   ├── message-bus.ts        # 公開+私聊頻道路由 & 事件系統
│   ├── agent.ts              # LLM 驅動的代理人
│   ├── team-lead.ts          # 會議主持人
│   └── orchestrator.ts       # 完整生命週期管理
├── roles/              # 角色系統
│   ├── presets.ts            # 10 個內建專家角色
│   └── personas.ts           # 自訂 .md 角色載入器
├── ui/                 # 使用者介面
│   ├── terminal-renderer.ts  # 終端機彩色輸出（chalk + ora）
│   ├── markdown-writer.ts    # 即時 Markdown 記錄產生器
│   └── cli.ts                # CLI 入口（commander + inquirer）
└── index.ts            # 公開 API 匯出
```

## 🚀 快速開始

### 安裝

```bash
git clone git@github.com:RyanWang0811/agent-team.git
cd agent-team
npm install
```

### 使用 Mock Provider（無需 API Key）

```bash
# 查看所有可用角色
npx tsx src/ui/cli.ts roles

# 啟動一場辯論（Mock 模式）
npx tsx src/ui/cli.ts discuss "微服務 vs 單體架構" --provider mock

# 指定角色
npx tsx src/ui/cli.ts discuss "設計認證系統" --roles architect,backend,security --provider mock

# 指定互動模式
npx tsx src/ui/cli.ts discuss "API 設計方案" --mode review --provider mock
```

### 使用 Cursor Cloud API

```bash
export CURSOR_API_KEY="your-api-key"
npx tsx src/ui/cli.ts discuss "資料庫拆分策略" --provider cursor
```

> API Key 從 [Cursor Dashboard](https://cursor.com) → Cloud Agents → API Keys 取得（需 Team/Business 訂閱）

## 💬 會議互動指令

在討論進行中，你可以即時輸入以下指令：

| 指令 | 說明 |
|------|------|
| `@agent-name 訊息` | 私訊特定代理人（只有該代理人看得到） |
| `/redirect 新方向` | 引導討論轉向新方向 |
| `/stop` | 立即結束會議 |

## 🎭 內建角色

| 角色 | 專長 |
|------|------|
| `architect` | 系統設計、分散式架構、可擴展性 |
| `backend` | API 設計、資料庫、效能 |
| `frontend` | UI/UX、前端框架、無障礙設計 |
| `dba` | 資料建模、索引、查詢優化 |
| `devops` | CI/CD、容器化、監控 |
| `security` | 應用安全、威脅建模 |
| `pm` | 產品策略、需求分析 |
| `qa` | 測試策略、邊界案例 |
| `performance` | 負載測試、效能優化 |
| `tech-writer` | 技術文件、開發者體驗 |

### 自訂角色

在專案根目錄建立 `.agent-team/teammates/<name>.md`：

```markdown
---
name: ml-engineer
title: 機器學習工程師
expertise: 模型訓練、推論優化、MLOps
personality: 數據導向，對未經驗證的假設持懷疑態度
---
你是一名機器學習工程師。你關注模型效能、訓練成本和推論延遲。
你會質疑任何沒有數據支撐的技術決策。
```

## 🔄 會議流程

```
1. 使用者輸入議題
2. Team Lead 分析需求 → 自動選角（最多 5 人）
3. [公開] Team Lead 宣布議題
4. [公開] 第一輪：各代理人提出初始觀點
5. [公開/私聊] 自由討論
   ├─ 公開回應與辯論
   ├─ 代理人自主發起私聊 → 結論摘要回流公開頻道
   └─ 使用者可隨時 @agent 私訊
6. Team Lead 偵測共識 → 結語 → 最終報告
```

## 🔌 Provider 擴充

系統使用 `LLMProvider` 介面抽象 LLM 後端，目前支援：

- **`cursor`** — Cursor Cloud Agents API（正式環境）
- **`mock`** — 腳本化回應（測試/開發）

要新增自己的 Provider，只需實作 `LLMProvider` 介面並註冊到工廠即可。

## 🧪 測試

```bash
npx tsx test/e2e.test.ts
```

## 📜 授權

MIT License
