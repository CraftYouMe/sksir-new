# Sksir New 当前项目审计与维护说明

> 本文是项目当前状态的汇总文档。技术约束以根目录 `AGENTS.md` 为准，用户使用与日常命令以 `README.md` 为准。

审计日期：2026-12-28
本地版本：`2026.12.28.5`
审计基准：发布提交 `ae93e10`（2026-08-16，基于 `2026.08.16.1` 发布流程），工作区干净

## 1. 当前结论

- 工作区干净，没有待保留的用户修改；`git diff --check` 通过。
- `node scripts\check.js` 36 项检查全部通过；`data/changelog.js` 校验为 288 条有效记录。
- `data/sites.json` 可正常解析，包含 6 个分组、86 个站点；运行时 `data/sites.js` 为 6 个 tab、86 个条目，两者一致。校验报告中的跨分组重复网址属于允许的重复入口，不是错误。
- `data/app-version.json`、`index.html` 页脚版本与 OSS 资源路径统一为 `2026.08.16.1`。
- 本轮完成安全、性能与代码质量三路静态审计，发现 3 个高危问题（搜索引擎右键菜单存储型 XSS、脚本跨域加载无 SRI/CSP、“奖励”分组口令硬编码且数据随包下发）、若干中危 SSRF/接口与隐私问题，以及首屏性能与 CSS 债务问题；清单见第 8 节。
- 2026-12-28 已修复并随 `2026.12.28.1` 发布：H1（搜索引擎 key 白名单 + 右键菜单去 `innerHTML`）、M3（接口检测仅放行 80/443 端口）、M5 部分（HSTS 与 `X-Frame-Options` 响应头，完整 CSP 待后续）、M6（Cookie 统一 `SameSite=Lax`，HTTPS 下 `Secure`）。其余项仍待办。
- 2026-12-28 完成首屏性能批处理并随 `2026.12.28.2` 发布：默认壁纸在 HTML 解析阶段注入响应式 `preload`（冷启动首访 LCP 收益最大）；搜索建议脚本移出首屏 defer 链、揭示后动态加载；设置资源预热与版本更新检查推迟到 load 后空闲。jQuery 移出首屏链、关键 CSS 内联、iOS 双壁纸解码因风险或约定未纳入本轮。
- 2026-12-28 完成 P1 图标与收藏调度批处理并随 `2026.12.28.3` 发布：`nav-render.js` 内置内存级图标状态表（ready/failed），跨组重复 URL 即时赋值、失效 favicon 直接回退占位且不再重复报错；桌面端收藏数据加载从 load 后空闲 1600ms 提前到 400ms，首屏资源竞争不变。MiSans FOUT、jQuery 首屏依赖、iOS 壁纸双解码经评估维持现状（理由见第 8 节）。
- 2026-12-28 完成第二轮 P1 批处理并随 `2026.12.28.4` 发布：搜索引擎数据脚本移出首屏 defer 链（阻塞链减为 7 个脚本），与搜索建议面板同为揭示后动态加载；实测确认 OSS 文本资源 gzip 协商已生效；CSS 重复选择器经测量安全合并收益仅约 740 字节，维持现状。
- 文档滞后已在本轮修正：旧版记录的 `2026.08.15.1`、286 条更新日志和 `d233238` 基准均已更新。

浏览器扩展是独立的 Manifest V3 交付物：源码在 `extension/`，构建产物默认在项目同级的 `sksir-new-extension/`，不混入网站部署目录。

## 2. 文档边界

项目只保留三类维护入口：

| 文件 | 用途 | 维护方式 |
| --- | --- | --- |
| `AGENTS.md` | AI 与维护者必须遵守的技术、安全、性能、移动端和发布约束 | 规则变化时更新 |
| `README.md` | 用户使用、收藏维护和常用命令 | 面向日常操作更新 |
| `docs/PROJECT-AUDIT.md` | 当前架构、审计结论、发布状态和历史摘要 | 每次结构性审计更新 |

`docs/baseline/` 中的 PNG 是历史视觉基线证据，不再配套维护阶段说明；它们不是首屏资源，也不作为真实 iPhone Safari 或安卓验收的替代品。

## 3. 当前架构

### 页面入口与首屏

- `index.html` 负责页面骨架、早期性能模式、iOS 高度变量、壁纸占位和版本显示。
- 主样式、图标字体和 MiSans UI 子集从当前版本 OSS 路径加载。
- 当前入口包含 7 个外部 `defer` JavaScript 模块：jQuery、主流程、存储、快捷入口数据、设置/搜索基础逻辑、快捷入口交互和启动调度。搜索引擎数据（`js/search-engines.js`）与搜索建议面板（`js/search-ui.js`）均移出首屏链，由 `bootstrap.js` 在首屏揭示后动态加载；搜索引擎脚本加载完成后补调 `searchData()` 与 `seList()`（set.js 的 ready 回调已加类型守卫）。扩展构建按显式清单复制 JS 文件，不受 index.html 标签变化影响。
- 收藏运行时数据 `data/sites.js`、收藏渲染器、状态检测样式/脚本、远程图标和更新日志不加入首页首屏资源链，按需或分批加载。
- `bootstrap.js` 负责首屏揭示，以及首屏完成后的低优先级任务调度（搜索建议面板加载、设置资源预热、收藏数据加载、更新检查等）。
- 首屏揭示仍挂在 `DOMContentLoaded`，被 7 个 defer 脚本整体门控；jQuery（89KB）因 `main.js` 顶层依赖保留在链首。壁纸由 `js/set.js` 的 `startBgImgInit()` 经 JS 启动，但 HTML 早期内联脚本会按当前版本号为默认内置壁纸注入响应式 `preload`，冷启动时壁纸下载与脚本链并行。
- 远程图标加载：`js/nav-render.js` 内置内存级图标状态表（`ready`/`failed`），重复 URL 即时赋值、失效 URL 直接回退本地占位；`js/quick-launch.js` 与 `js/set.js` 的两处 `window.SksirIconCache` 判断保留但运行时未定义，按设计退化为直连（快捷入口与自定义列表图标数量小）。移动端收藏图标按 4 张/45ms 分批，桌面端整批，分批逻辑本身有效。

### JavaScript 职责

| 区域 | 入口文件 | 责任 |
| --- | --- | --- |
| 启动与首页 | `js/main.js`, `js/bootstrap.js` | 时间、首页布局、提示、更新检查、搜索建议面板与设置资源调度 |
| 存储与配置 | `js/storage.js`, `js/set.js` | Cookie/localStorage、搜索、壁纸、设置入口 |
| 搜索 | `js/search-engines.js`, `js/search-ui.js` | 搜索引擎配置、建议、本地收藏匹配和面板交互 |
| 快捷入口 | `js/quick-launch-data.js`, `js/quick-launch.js` | 数据清洗、排序、数量设置、自定义入口和拖动 |
| 收藏中心 | `js/bookmarks.js`, `js/nav-render.js` | 分组筛选、搜索、卡片渲染、延迟图标和工具栏 |
| 设置中心 | `js/settings.js` | 设置分组、关于、更新日志延迟加载和收藏显示行数 |
| 壁纸与状态 | `js/wallpaper.js`, `js/status-dot.js` | 壁纸切换、iOS 同图变量、按需状态检测 |

jQuery 仍保留在生产依赖中，当前采用渐进迁移，不为删除依赖进行高风险集中重写。

### 数据与维护工具

- `data/sites.json` 是收藏的规范化源数据。
- `data/sites.js` 是线上兼容运行时产物；修改收藏后必须由脚本重新生成。
- `scripts/manage-sites.js` 启动本地收藏管理器，服务只监听 `127.0.0.1`。
- `scripts/migrate-sites.js` 负责迁移、生成和兼容性校验。
- `scripts/generate-changelog.js` 根据 Git 历史生成 `data/changelog.js`；更新日志只在设置中心打开相关分栏时加载。

### 接口与发布

- `api/check.js` 只允许检测收藏数据中的域名，并拦截 localhost、内网、link-local、metadata 等地址。
- `api/bing.js` 仅按需获取必应壁纸地址。
- Vercel 提供 HTML、版本文件和 API；OSS 提供 CSS、JavaScript、字体、收藏数据、更新日志、图标和壁纸。
- OSS 资源使用不可覆盖的版本目录和长期缓存。当前仓库内 `assets/oss/` 的本地内置资源目录为 `2026.07.30.6`，它只用于本地预览补齐资源，不能证明当前版本 OSS 已上传完整。
- 本轮已完成 Git 提交 `d233238`，并成功上传、验证 `2026.08.03.15` OSS 版本目录，共 106 个资源；本地 P1/P2 优化已进入 `2026.08.15.1` 发布流程。

### 浏览器扩展

- `extension/manifest.json` 使用 `chrome_url_overrides.newtab` 接管新建标签页；不声明非法的 `chrome_settings_overrides.startup_pages`，浏览器启动页需在 Chrome 中选择“打开新标签页”，随后由扩展接管为本地导航页。
- `npm run build:extension` 从现有 `index.html`、CSS、JavaScript、字体、数据和本地 UI 资源生成独立本地新标签页，不使用 iframe 或线上页面 HTML/脚本。
- 扩展保留网页端的 `localStorage`、Cookies、设置数据导入/导出和懒加载边界；内置站点图标在构建时改写为扩展内本地资源，不访问远程 favicon。
- 默认壁纸、字体、图标字体、核心 CSS、延迟加载脚本和更新日志均打包到扩展；状态检测和每日壁纸 API 继续使用线上接口。
- 构建脚本默认输出到项目外的 `D:\导航站和博客文件\sksir-new-extension`，并拒绝项目目录内的自定义输出路径。

## 4. 当前功能边界

- 首页搜索、搜索引擎切换、搜索建议和快捷入口保持原有兼容键。
- 收藏中心采用玻璃工具栏，支持分组、分类、搜索、测速、设置、关闭、延迟图标和内容区滚动。
- 收藏中心显示行数合法范围为 1 至 6，键名为 `sksir-bookmark-visible-rows`，损坏或缺失时回退 6 行。
- 设置中心使用统一玻璃分类工具栏；关于页包含本站信息和按需加载的更新日志。
- 壁纸、性能模式、iOS Safari 高度/安全区规则和 `sw.js` 退役策略属于稳定边界，修改前必须先阅读 `AGENTS.md`。
- `奖励` 只是前端隐藏分组，不是安全隔离，未经确认不得移动到公开分组。2026-12-28 审计确认：口令明文硬编码在 `js/main.js`（`"mypassword"`），分组 11 个条目随 `data/sites.js`/`data/sites.json` 公开下发，解锁前已存在于 DOM（仅 `visibility:hidden`）。搜索与收藏搜索已正确排除该分组，但数据本身无法隐藏；若内容需要保密，必须改为服务端按口令下发，不能继续随公开数据文件发布。

## 5. 历史实施摘要

旧阶段文档已经合并为以下事实摘要，后续不再按旧阶段“下一步”重复施工：

| 时间 | 已落地内容 |
| --- | --- |
| 2026-07-25 | 完成视觉基础、页面骨架、收藏数据规范化和本地收藏管理器；保留首屏延迟加载边界。 |
| 2026-07-25 至 2026-07-26 | 完成收藏中心、设置中心和 JavaScript 职责拆分；搜索、快捷入口、壁纸及启动调度模块接入。 |
| 2026-07-26 至 2026-07-29 | 完成搜索建议容错、搜索引擎面板、设置中心关于页和生成式更新日志。 |
| 2026-08-02 | 完成收藏/设置悬浮工具栏、卡片密度、拖动落点、设置中心滚动和收藏显示行数调整。当前版本为 `2026.08.02.14`。 |
| 2026-08-03 | 完成 Chromium 扩展本地化构建、启动接管、浏览器启动页适配、favicon 本地缓存、首屏搜索框稳定渲染、本地壁纸预加载、搜索聚焦态白色背景/深色图标、搜索进出状态类、首次加载取消过渡优先级、关闭状态帧、背景模糊恢复过渡、收藏中心背景聚焦效果、快捷入口拖动残影和设置选项字体统一修复；本轮补齐扩展设置选项字号，并精修首页 fallback 背景与快捷入口触控/焦点状态。当前版本为 `2026.08.03.15`。 |
| 2026-08-15 | 完成 P1/P2 首轮界面优化：快捷入口窄屏自动换行，移动端设置分栏触控区域提升至 42px，减少横向溢出并改善触控命中。当前版本为 `2026.08.15.1`。 |
| 2026-08-16 | 发布 `2026.08.16.1`（浅色设置工具栏对齐等），基准提交 `ae93e10`。 |
| 2026-12-28 | 完成安全、性能、代码质量三路静态审计，发现 3 个高危、多个中危问题与首屏性能瓶颈；修正本文档版本与更新日志条数滞后。纯文档审计，不部署、不递增版本。 |
| 2026-12-28 | 修复 H1（搜索引擎 key 白名单与右键菜单 `innerHTML` 注入）、M3（`/api/check` 仅放行 80/443 端口）、M5 部分（vercel.json 增加 HSTS 与 `X-Frame-Options`）、M6（Cookie 统一 `SameSite=Lax`，HTTPS 下 `Secure`）；版本递增至 `2026.12.28.1`。 |
| 2026-12-28 | 首屏性能批处理：默认壁纸早期内联 preload、搜索建议脚本移出首屏链改为揭示后动态加载、设置预热与更新检查推迟到 load 后空闲；`validate-sites.js` 改为忽略换行符差异（Windows autocrlf 检出新阻塞）；版本递增至 `2026.12.28.2`。 |
| 2026-12-28 | P1 批处理：`nav-render.js` 内存级图标状态表（去重 + 失败记忆），桌面端收藏数据加载提前到 load 后 400ms；版本递增至 `2026.12.28.3`。 |
| 2026-12-28 | 第二轮 P1：搜索引擎数据脚本移出首屏 defer 链改为揭示后动态加载（阻塞链 8→7 脚本），set.js ready 回调加守卫并由 bootstrap 补调；实测确认 OSS gzip 生效、CSS 相邻重复合并收益不足 1KB 维持现状；版本递增至 `2026.12.28.4`。 |
| 2026-12-28 | 收藏数据更新（用户手动修改）：移除影视森林、AUETE、555影视等失效入口，全球通替换为魔戒VPN，樱花动漫切换备用域名，番剧狗更新为番番狗，部分失效条目隐藏；站点数 86→80；MiSans UI 子集用系统 MiSans Regular 4.003 源重新生成（新增魔戒阵亡等字形）；版本递增至 `2026.12.28.5`。 |

历史阶段说明、重复的发布说明和旧的重构实施手册已删除；用户可见的更新历史仍由 `data/changelog.js` 生成并在设置中心展示。

## 6. 发布前检查

文档或纯维护改动如果不部署，可不更新版本和 OSS。任何会进入生产部署的功能改动必须：

1. 完成功能和数据修改。
2. 使用 `node scripts\update-version.js YYYY.MM.DD.N` 生成新版本。
3. 使用 `node scripts\generate-changelog.js --pending "具体变化" --detail "用户结果"` 生成本轮日志。
4. 运行 `node scripts\check.js` 和 `git diff --check`。
5. 提交全部改动。
6. 提交后运行 `node scripts\upload-oss-assets.js` 并确认关键资源状态码、MIME 和字体 CORS。
7. OSS 验证成功后才推送或触发 Vercel 部署。
8. 部署后核对 HTML、`data/app-version.json`、页脚和 OSS 版本目录一致，并抽查 CSS、JavaScript、字体、`data/sites.js`、`data/changelog.js`。

真实设备验收仍需在发布前由维护者完成：PC 核心交互、iPhone Safari 键盘/背景/安全区、standalone、安卓输入框/建议/分类滚动，以及离线和资源失败场景。静态检查通过不等于这些设备场景已通过。

## 7. 本次文档清理记录

已删除并整合：

- `docs/REFACTOR_PLAN.md`
- `docs/phase2-data-model.md`
- `docs/phase3-bookmark-editor.md`
- `docs/phase4-bookmark-center.md`
- `docs/phase5-settings-center.md`
- `docs/phase6-javascript-modules.md`
- `docs/phase7-device-checklist.md`
- `docs/phase7-release-audit.md`
- `docs/release-notes-2026.07.26.25.md`
- `docs/release-notes-2026.07.29.1.md`
- `docs/release-notes-2026.08.02.9.md`
- `docs/baseline/README.md`
- `docs/baseline/phase1/README.md`

以后新增结构性审计时更新本文；不要重新创建按 Phase、版本或单次发布拆分的重复说明文件。

## 8. 2026-12-28 审计发现（待处理清单）

以下结论来自静态代码审计与本地复验；标注“需实机/线上确认”的项不能用静态检查替代。
随 `2026.12.28.1` 已修复：H1、M3、M6，以及 M5 中的 HSTS 与 `X-Frame-Options`（完整 CSP 因内联脚本需 nonce/hash 改造，未纳入本轮）。

### 高危

| 编号 | 问题 | 位置 | 修复方向 |
| --- | --- | --- | --- |
| H1 | 搜索引擎右键菜单存储型 XSS：`key` 未转义直接拼入 `innerHTML`，`sanitizeList` 只校验 `url` 不校验 `key`；key 来自 cookie `se_list`，导入配置时原样写入 | `js/search-engines.js:38-54,271-274`；`js/settings.js:477-479` | 已修复（`2026.12.28.1`）：key 做正整数白名单，非法 key 重编号；菜单改 `createElement` + `setAttribute` |
| H2 | 全部应用脚本跨域加载自 OSS bucket，无 SRI、无 CSP 兜底；bucket 与博客图片共用，写入面大 | `index.html:458,503-511`；`js/main.js:167-179` | 为版本化静态脚本加 SRI；`vercel.json` 增加 CSP；或把 JS 迁回同源 |
| H3 | “奖励”分组口令硬编码、条目随公开数据下发，仅 CSS 隐藏 | `js/main.js:705`；`data/sites.js`（奖励 tab）；`data/sites.json` | 隐藏分组不进入公开数据文件；口令校验移至服务端 |

### 中危

- M1 SSRF TOCTOU：`api/check.js:186-209` DNS 校验与 `fetch` 各自解析，存在 DNS 重绑定窗口；需固定解析结果到连接层。
- M2 IPv6 黑名单不完整（已实测）：`::ffff:7f00:1`、`::127.0.0.1`、`64:ff9b::/96`（NAT64）、`2002::/16`（6to4）均可绕过，见 `api/check.js:113-130`。
- M3 白名单只比对主机名，无端口/路径限制（`api/check.js:161-194`），数据中存在 `vip.aqdm327.com:20844` 非标端口条目。端口限制已修复（`2026.12.28.1`，仅放行 80/443）；路径约束未做。
- M4 `/api/check`、`/api/bing` 无鉴权、无限流；403/200 差异可枚举白名单（含隐藏分组成员）。
- M5 缺 CSP / HSTS / 防点击劫持头（`vercel.json` 仅有缓存与 Referrer-Policy 等）。HSTS 与 `X-Frame-Options: DENY` 已修复（`2026.12.28.1`）；完整 CSP 因 3 段内联脚本需 nonce/hash 改造，未纳入本轮。
- M6 搜索相关 cookie 无 `Secure`/`SameSite`，且 cookie 值决定搜索表单 `action`（`js/set.js:855-862`），可劫持搜索到钓鱼 URL。已修复（`2026.12.28.1`）：`Cookies.defaults` 统一 `SameSite=Lax`，HTTPS 下 `Secure`。
- M7 搜索建议走 JSONP（`js/search-ui.js:336-388`），第三方响应以脚本形式在本域执行，无法加 SRI；建议改同源代理或移除。
- M8 `vercel.json` 给 `/data/*.js` 设一年 `immutable`，撤销恶意域名后浏览器缓存不会失效。
- M9 设置导入只校验结构不校验内容（`js/settings.js:396-448`），放大 H1/M6。

### 性能（首屏目标约 0.5s）

- P0-1 首屏揭示挂在 `DOMContentLoaded`，被 defer 脚本整体门控；`2026.12.28.4` 起链上减为 7 个脚本（搜索建议面板与搜索引擎数据均移出），jQuery（89KB）因 `main.js` 顶层依赖保留在链首，遮罩 160ms 与淡出 280ms 未动（动画规范）。
- P0-2 已修复（`2026.12.28.2`）：HTML 早期内联脚本按当前版本号为默认内置壁纸注入响应式 `preload`（desktop/mobile 双变体，媒体查询与 `js/set.js` 的 720px 断点一致），冷启动壁纸下载与脚本链并行；必应每日（type 2）与自定义（type 5）壁纸地址未知，按设计不预热。
- P0-3 已修复（`2026.12.28.2`）：设置资源预热从 `setTimeout 0` 移到 `bootstrap.js` 的 `runAfterLoadIdle`，不再与首屏壁纸、字体、脚本竞争带宽。
- P0-4 `style.css` 全量阻塞渲染（174KB / 838 个规则块），内联关键 CSS 因高视觉回归风险未纳入本轮。
- P1 远程图标已修复（`2026.12.28.3`）：`nav-render.js` 内存级图标状态表，跨组重复 URL（11 个）即时赋值、失效 favicon 直接回退占位不再重复报错；移动端 4 张/45ms 分批原本即生效。快捷入口前 5 个图标 `eager` + `fetchpriority=high` 属首屏内容，维持设计。
- P1 更新检查时机已调整（`2026.12.28.2`）：从首屏后 650ms 移到 load 后空闲；版本更高时 `location.replace` 整页重载的语义保留（属既定更新策略，非本轮范围）。
- P1 MiSans-UI 98KB preload + `font-display: swap`，首访必然 FOUT；子集仅约 600 字符，动态文本可能混排。评估结论：维持现状——`swap`+preload 是首屏文字少时的正确组合，改 `optional` 会在慢网下整页永久回退系统字体；扩大子集与 98KB 体积直接冲突。
- P1 jQuery 89KB 占首屏 JS 约 42%。评估结论：维持现状——`main.js` 顶层 `$(...)` 依赖使其无法移出首屏链，AGENTS.md 明确禁止为删除依赖做高风险集中重写，只能渐进迁移。注意 `js/main.js:129-162` 的时钟并非与内联时钟重复：内联脚本只负责首帧初始值，main.js 的递归 `setTimeout` 才是走时来源。
- P1 iOS 壁纸被同时用作 `<img>` 与 `background-image`（`css/style.css:4329,4356,4370`；`js/set.js:610-666`），双份解码合成。评估结论：维持现状——紧邻 AGENTS.md 壁纸/iOS 稳定边界（object-fit、背景缩放、fixed 定位、安全区），收益需真机测量，风险不对等。
- P2 CSS 债务：`style.css` 113 组重复选择器、74 处 `!important`；`settings.css` 126 组重复选择器。
- 传输压缩已实测确认（`2026-12-28`）：OSS 对文本资源按 `Accept-Encoding` 协商 gzip（`css/style.css` 等返回 `Content-Encoding: gzip`），审计第 2 节的 OSS gzip 疑问关闭，无需改动上传流程。
- CSS 重复选择器债务实测（`2026-12-28`）：`style.css` 仅 2 组相邻重复（可安全合并约 413 字节）、`settings.css` 仅 4 组（约 327 字节），合计不足 1KB；全文件 112/125 组重复均为非相邻，合并到末次位置会改变与其它规则的级联交错（属性集不完全重叠时顺序敏感），级序不安全。结论：维持现状，收益与风险不对等。
- 需实机/线上确认：真实 FCP/LCP 与长任务；iPhone Safari 键盘收起后 `--app-height` 抖动；backdrop-filter 在 iOS 滚动/键盘期的帧率（iOS 被排除在自动降级之外，`index.html:243-263`）。

### 代码质量与维护

- `index.html:271-273` 在 head 判断 `window.jQuery` 设置 `jQuery.fx.off`，但 jQuery 是 defer 加载，性能模式对 jQuery 动画不生效。
- `scripts/check.js` 未覆盖 `scripts/preflight.js`、`extension/background.js`；`package.json` 无 test/lint 脚本。
- `tools/bookmark-editor/editor.js:144,165,172` 使用 `confirm`/`alert`，且依赖 `/api/sites`、`/api/validate`、`/api/save`，而 `api/` 下只有 `check.js`、`bing.js`，该工具在当前部署下不可用。
- `.gitignore` 仅两行，未忽略 `backups/`。
- 版本目录硬编码在 `js/main.js:167`、`js/set.js:470-483`；`window.sksirAssetBase` 等变量全仓库未定义，更新日志走 Vercel 相对路径，与其它资源的 OSS 路径不一致。

### 本轮已确认无问题的项

- `vercel.json` 无过度宽松 CORS、无 `rewrites`；`/`、`/index.html`、`/sw.js`、`/data/app-version.json`、`/api/check` 缓存策略合理。
- `sw.js` 仅注销历史 SW 并清理 `nav-cache-`，符合 AGENTS.md 退役策略。
- 扩展 `manifest.json` 权限最小（`permissions: []`，`host_permissions` 仅 `https://sksir.top/*` 且有实际用途）。
- 前端其余 DOM 注入面（搜索建议渲染、收藏搜索、快捷入口、书签编辑器）均使用 `createElement` + `textContent`，未发现除 H1 外的注入点。
- 仓库无硬编码凭证；`data/sites.*` 无密钥与内网地址。
- 输入框字号无低于 16px 的规则（6 处小字号均属标签、徽标与关闭按钮，非输入控件）。
