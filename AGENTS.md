# 项目约束

- 拾记是单用户本地应用。不要主动扩展云同步、多用户或通用平台能力。
- 测试集中于数据损坏、重复写入和关联不一致等关键风险；不为简单 CRUD、格式转换或实现细节堆测试。保留的测试应能说清保护什么。
- 涉及现有数据库的变更，先核实实际数据与迁移需求。验证时使用隔离数据目录和独立端口，避免改动用户数据或干扰运行中的实例。
- 付款计划不等于交易，摊销不新增付款；关联退款抵扣原支出。修改相关流程时保持这些口径一致。
- `frontend/src/api/schema.d.ts` 从后端 OpenAPI 由 `openapi-typescript` 生成（只生成纯类型，轻量透明，不引入额外请求运行时）。
- 前端使用 Radix Themes、TanStack Query（统一管理列表缓存与变更后刷新）和 ECharts（收支与趋势图表）；ESLint 负责代码规则，Prettier 负责格式，tsc 负责类型检查。
- Python 使用 uv 和项目 `.venv`，固定常规版 CPython 3.15.2；Ruff 目标为 `py315`，统一负责 lint、import 排序和格式化，行宽 100，保留 `ruff check` 与 `ruff format --check`。不新增永久测试或进行无关的全库格式化。
- 应用配置统一由设置页面管理，保存于独立的 `data/settings.db`，密钥配套保存在 `data/.key`。日常记录与账目保存于实例目录下的 `tally.db`，求职档案、岗位、遇到记录、分析及追问独立保存于 `jobs.db`，两库不交叉写入。
- 分类设置只影响今后的选项，不改历史记录；已使用的旧分类仍需正常显示、筛选和统计。
- 通过 `uv run python -m service` 管理后台实例。`local-service` 负责进程、实例锁、运行记录（数据目录下的 `runtime/tally.instance.json`）和 Windows 命名事件关闭。保持管理命令和 `GET /health` 的 JSON v1 契约。
- 后台进程先设置 `TALLY_DATA_DIR` 再加载后端。FastAPI lifespan 负责初始化数据库和启停解析队列；查询服务状态和导出 OpenAPI 时不得初始化业务数据。
- README 保持简洁，介绍项目与必要操作；不记录开发过程，不另建决策流水账。
- 后端位于 `backend/`，开发入口为 `backend.app:app`；前端页面、领域组件和专属样式位于 `frontend/src/features/`。
- 六份提示词由设置页管理：消费分类、饮食提取、批量分块、财务事件、岗位提取、岗位匹配。设置库只保存覆写，未覆写时使用领域模块内置默认值。模型请求通过不可变快照使用设置，修改提示词必须校验占位符。
