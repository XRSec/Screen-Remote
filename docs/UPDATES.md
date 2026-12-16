# v4.4.3.22

## 内置 Tailscale 稳定性加固、原生发现与测速链路完善 (Built-in Tailscale Stability, Native Discovery & Benchmark Support)

- **Android 沙盒闪退与主线程 ANR 修复**：在 `tsnet_bridge.go` 启动前自动准备应用私有 `logs` / `cache` / `tmp` 目录并导出 `TS_LOGS_DIR`、`XDG_CACHE_HOME`、`TMPDIR` 与兜底 `HOME`，彻底解决 Android 沙盒下 `logpolicy.LogsDir` 触发 `SIGABRT` 闪退的问题，并在 `runConnect` 顶层增加 `recover()` 防御兜底；同时将 `TailscaleRuntimeManager` 全部阻塞引擎调用切至 `Dispatchers.IO` 避免 UI 线程卡顿。
- **内置 `tsnet` 原生 Peer 发现与版本标识修复**：新增 `tsnet_discovery.go` 导出 `ListPeersJSON()`（经 `LocalClient().Status` 拉取完整对端，兼容 Headscale 自定义网段）与 `ProbeAdb()`（直走 `tsnet` 隧道探测 TCP/TLS ADB），并重编 4-ABI 16 KB 页对齐 `tsnet-android.aar`；`build_aar.sh` 注入 `-ldflags` 版本标记（`1.106.6-screenremote`），消除 Tailscale 控制台 `-ERR-BuildInfo` 显示。
- **连接延迟测试接入 `tsnet` 与自动续期教程细化**：修复 `AdbLatencyBenchmark` 中 `ConnectionTransport.TAILSCALE` 绕过 `TailscaleTunnelResolver.ensureForward()` 的遗漏，并在 `finally` 严格释放 `ForwardLease` 防泄漏；同步细化内置 Tailscale 高级设置中可滚动双语 OAuth 配置教程（明确 `Tag owner` 与 `Keys → Auth Keys (Write)` 权限选择）。
- **Built-in Tailscale Hardening, Native Discovery & Benchmarking**: Fixed Android sandbox `logpolicy.LogsDir` `SIGABRT` crashes by provisioning private `logs/cache/tmp` directories and exporting `TS_LOGS_DIR` / `XDG_CACHE_HOME` / `TMPDIR` / fallback `HOME` with top-level `recover()` protection, and offloaded blocking `TailscaleRuntimeManager` calls onto `Dispatchers.IO`. Added native `ListPeersJSON()` and `ProbeAdb()` over `tsnet` (rebuilt 4-ABI 16 KB-aligned AAR), stamped `-ldflags` versions (`1.106.6-screenremote`) to eliminate `-ERR-BuildInfo`, routed `AdbLatencyBenchmark` Tailscale rounds through `TailscaleTunnelResolver.ensureForward()` with strict `ForwardLease` cleanup, and expanded the scrollable bilingual OAuth auto-renewal setup guide.

## 附近 ADB 五通道全并行流式扫描与发现列表统一 (5-Channel Concurrent Streaming ADB Discovery & Unified Pickers)

- **T+0 ms 五通道全并行 + 流式判活**：重构 `NearbyAdbScanner` 为历史端点、本机常用/自定义端口、内置 `tsnet`、系统 Tailscale VPN 与局域网单波 256 并发流式判活五路并行起跑，移除 Android 10+ 失效的 ARP 死等；单台 IP 收到 TCP RST 后立即触发常用与自定义端口扫描，共享跨阶段 `foundHosts` 跳过已命中主机的 35,536 个动态高位端口，并对局域网 `fastRst` 动态扫描收紧至 40 ms 超时 / 128 并发且优先探测 `32768..49999`，同时对 `tsnet` Peer 增加首探超时剪枝。
- **首页与编辑会话共享缓存及严格按协议分流**：将 `MainScreen` 的 `NearbyAdbScanController` 透传至主/备会话地址编辑页，未点击刷新时直接复用首页扫描结果与实时进度；严格区分协议展示（TCP 仅显 TCP ADB、mDNS 仅显 mDNS、Tailscale 展示 `tsnet` 原生节点与 `100.64.0.0/10` 节点），并支持将 `Tailscale` 直接作为主/备设备类型选择。
- **5-Channel Streaming Discovery & Unified Session Pickers**: Refactored `NearbyAdbScanner` into a T+0 ms five-channel parallel pipeline (history, local host, built-in `tsnet`, system Tailscale VPN, and 256-way streaming LAN liveness), sharing cross-stage `foundHosts` to skip dynamic scanning on already-found hosts, pruning slow `tsnet` peers on first timeout, and tightening fast-RST LAN dynamic probing to 40 ms / 128 workers prioritizing `32768..49999`. Shared `NearbyAdbScanController` between Home and the session editor for seamless cache/progress reuse with strict per-transport filtering (TCP-only, mDNS-only, Tailscale) and direct primary/backup Tailscale device type selection.

## 手机端全量子弹窗 `0.95f` 等宽、手势交互与全量双语清扫 (Unified `0.95f` Mobile Dialogs, Gestures & Bilingual Sweep)

- **全端手机子弹窗统一 `0.95f` 等宽**：将 `IOSAlertDialog`、`SessionManagementCenteredDialog` 与 TCP / Tailscale / mDNS / USB 设备选择弹窗统一对齐为 `AppDimens.WINDOW_WIDTH_RATIO`（`0.95f`）并补齐 `usePlatformDefaultWidth = false`，消除手机端嵌套弹窗双重缩窄问题。
- **卡片手势直觉优化与全量中英双语清扫**：首页会话卡片调整为按住长按即弹操作菜单、继续挪动无缝切入拖拽排序；补齐 `values-zh/strings.xml` 并清扫全应用残留硬编码文案，按领域拆分大文案文件保持工程整洁。
- **Unified `0.95f` Mobile Sub-Dialogs, Gestures & Bilingual Polish**: Standardized `IOSAlertDialog`, `SessionManagementCenteredDialog`, and all device-discovery dialogs onto `0.95f` width with `usePlatformDefaultWidth = false`, refined Home card long-press to open the action menu immediately while transitioning into drag-reorder on movement, added `values-zh/strings.xml`, and completed a full app-wide bilingual copy sweep.

## 调试诊断与 `screen-remote-mcp` v0.6.0 升级 (Debug Diagnostics & `screen-remote-mcp` v0.6.0)

- **MCP v0.6.0 与语义树修复**：为 `DebugSemanticsExporter.register/unregister` 补齐 `@JvmStatic` 修复 `get_ui_semantics` 反射注册；扩展调试诊断 Provider（`tailscale` / `discovery` / `sessions`）与 `screen-remote://` DeepLink 设置/远控路由，并升级 `tools/screen-remote-mcp` 至 `v0.6.0`（68 项单测与 16 工具实机 smoke test 全绿）。
- **Diagnostics & MCP v0.6.0**: Added `@JvmStatic` to `DebugSemanticsExporter.register/unregister` to fix `get_ui_semantics`, expanded read-only debug diagnostics (`tailscale`, `discovery`, `sessions`) and `screen-remote://` deep-link routes, and upgraded `tools/screen-remote-mcp` to `v0.6.0` (68 unit/integration tests and 16 live read-only smoke checks passing).

# v4.4.3.21

## Android 端内置 Tailscale（免 VpnService 跨网直连）(Built-in Android Tailscale without VpnService)

- **用户态 4-ABI `tsnet-android.aar` 与 16 KB 页对齐**：集成无需 `VpnService` 权限的用户态 Tailscale 运行时，原生构建覆盖 `arm64-v8a` / `armeabi-v7a` / `x86_64` / `x86` 四架构并满足 Android 15+ 16 KB ELF 页对齐要求；针对 Android 11–16 SELinux 对 Netlink 路由套接字的限制，在原生层通过 `getifaddrs(3)` 适配网络接口枚举，保证跨系统版本稳定运行。
- **凭据安全与自动续期**：Tailscale 配置与认证凭据通过 Android Keystore AES-256-GCM 加密存储，并内置 OAuth 客户端自动签发与续期临时授权密钥，无需用户手动反复生成。
- **同层并发竞速与生命周期回收**：接入同层并发连接竞速体系（优先级 `USB > MDNS > TCP > TAILSCALE`，配备 280ms 决策窗避免慢链路抢跑）；本地端口转发租约（`ForwardLease`）严格绑定 `AdbConnection` 生命周期，结合应用前后台状态执行空闲连接回收，防止句柄与后台电量泄漏。
- **独立地址槽位与去术语化 Miuix 设置页**：每个会话配置新增独立的 Tailscale 地址槽位，与局域网/USB 地址并行协作；在「设置 → ADB 管理」下提供遵循 Miuix 设计规范、去术语化的中英双语 Tailscale 设置页。
- **Built-in Android Tailscale (VpnService-Free)**: Embedded a userspace 4-ABI (`arm64-v8a`, `armeabi-v7a`, `x86_64`, `x86`) `tsnet-android.aar` with 16 KB ELF page alignment and Android 11–16 SELinux `getifaddrs(3)` interface enumeration support—requiring no `VpnService` permission. Added Android Keystore AES-256-GCM credential encryption, automatic OAuth key renewal, same-layer concurrent connection racing (`USB > MDNS > TCP > TAILSCALE` with a 280ms decision window), `ForwardLease` lifecycle binding to `AdbConnection` with foreground/background idle reclamation, a dedicated per-session Tailscale address slot, and a de-jargoned bilingual Miuix settings screen.

## NDK 升级至正式版 `30.0.16248370` (Stable NDK `30.0.16248370` Alignment)

- **全链路构建工具链统一**：将本地与 CI 构建环境 NDK 统一升级至正式版 `30.0.16248370`，同步对齐 `Screen-Remote/app/build.gradle.kts`、`external/dadb/dadb-android/build.gradle.kts` 与 `.github/workflows/build-and-release.yml`。
- **Toolchain NDK Alignment**: Upgraded the local and CI NDK toolchain to stable `30.0.16248370` across `Screen-Remote/app/build.gradle.kts`, `external/dadb/dadb-android/build.gradle.kts`, and `.github/workflows/build-and-release.yml`.

## 修复 API 37 静默 mDNS 扫描误弹本地网络授权框 (Fix Spurious API 37 Local Network Dialog on Silent mDNS Scan)

- **权限门控与授权后自动恢复**：在 `MdnsSessionDiscoveryManager` 中为 Android API 37+ 增加 `ACCESS_LOCAL_NETWORK` 权限门控，避免后台/静默 mDNS 在线状态探测意外触发系统「选择要连接的设备」本地网络授权弹窗，并在用户显式授权后自动恢复局域网发现。
- **API 37 `ACCESS_LOCAL_NETWORK` Gating**: Gated silent mDNS discovery in `MdnsSessionDiscoveryManager` on `ACCESS_LOCAL_NETWORK` for Android API 37+ to stop spurious system "Choose a device to connect" local-network prompts, automatically resuming discovery once permission is granted.

## 首页会话卡片交互与 iOS 风格拖拽动效升级 (Home Session Card Gestures & iOS-Style Drag Polish)

- **去把手整卡直觉交互**：移除卡片右下角拖动把手，统一为整卡交互——长按不动松手弹出操作菜单，长按并拖动直接进入拖拽排序，消除双重触发与误触。
- **精细化拖拽动效反馈**：引入 iOS 风格浮起阴影与高光、虚线落位槽盒子、非拖动卡片景深退让以及落位动画期间的 `zIndex` 防穿模保护，拖放体验更自然跟手。
- **Full-Card Drag & iOS-Style Visuals**: Removed the bottom-right drag handle in favor of unified full-card gestures (long-press and release for context menu; long-press and move for direct drag reordering) with iOS-style lift shadows, a dashed drop-slot placeholder box, depth-of-field recession for resting cards, and settle-phase anti-clipping z-order protection.

## 全功能引导体系升级（14 页双语指南 + 设置常驻回看）(14-Page Bilingual Feature Guide & Permanent Settings Entry)

- **14 页全量能力与排障引导**：升级为 14 张覆盖全量核心能力与高频排障指引的中英双语引导卡片，顶部采用进度条与页码指示，底部提供「上一页 / 下一页」单手翻页按钮。
- **解耦版本号与常驻回看入口**：将自动弹出逻辑与版本号解耦，仅在首次安装使用时自动展示，避免老用户每次升级被打断；同时在「设置 → 反馈与支持」底部新增常驻「功能引导」入口，支持随时回看。
- **Upgraded 14-Page Onboarding & Settings Entry**: Expanded onboarding into 14 bilingual guide cards covering full capabilities and common troubleshooting with a progress bar, page counter, and one-handed Prev/Next buttons. Decoupled auto-popup from version upgrades so it appears only on first use, and added a permanent "Feature Guide" entry at the bottom of Settings → Feedback & Support.

## 主页与设置页水平滑动导航 (Horizontal Swipe Navigation Between Home & Settings)

- **顺滑双端滑动切换**：主页空闲态支持向左滑动直接进入设置页；设置根页面支持向右滑动并伴随实时 `translationX` 跟手位移离开设置，同时与纵向滚动、边缘返回手势及拖拽排序保持严格冲突隔离。
- **Swipe-to-Settings Navigation**: Added horizontal swipe-left on the idle home screen to open Settings and swipe-right on the Settings root screen with live `translationX` tracking to dismiss Settings, cleanly isolated from vertical scrolling, system edge gestures, and drag reordering.

# v4.4.3.20

## 非 Root 远程图案/文本解锁 (Non-Root Remote Pattern & Text Unlock)

- **悬浮菜单一键远程解锁（#3）**：在远控悬浮菜单（更多操作折叠行）中新增图案密码 / 文本密码远程解锁入口，无需 Root 权限即可在锁屏状态下唤醒屏幕、上滑调出锁屏界面并完成 3×3 九宫格图案滑动或文本/PIN 密码输入解锁。
- **架构重构与安全/兼容性加固**：拆分为独立 `feature/remote/unlock/` 引擎，实现视频流分辨率到物理屏幕坐标的精准换算（兼容默认 `maxSize=1920` 缩放与横竖屏切换）、日志敏感信息脱敏、取消/异常路径下的手势触点释放与协程清理、图案区域缓存防误触保护，以及对齐应用主题的 Miuix / `IOSAlertDialog` 双语界面。
- **Non-Root Remote Pattern & Text Unlock (#3)**: Added a remote unlock entry in the floating toolbar's expanded menu supporting both 3×3 pattern gestures and text/PIN password unlock without root. Extracted the dedicated `feature/remote/unlock/` engine with video-to-device coordinate mapping (supporting `maxSize` scaling and orientation changes), redacted diagnostics, cancellation-safe touch release, pattern bounds caching guards, and bilingual Miuix/`IOSAlertDialog` UI.

## 首页会话列表拖拽排序 (Home Session List Drag-and-Drop Reordering)

- **支持拖拽调整会话顺序并持久化**：首页会话列表新增卡片拖拽手柄，在全部会话与分组筛选视图下均可按住拖动调整会话顺序并持久化保存；分组筛选视图采用槽位保留子集重排，不影响其他分组会话相对位置，同时支持列表边缘自动滚动、平滑补间动画，并完整保留单击连接与长按上下文菜单交互。
- **Drag-and-Drop Session Reordering**: Added drag handles on home session cards for persistent reordering in both all-sessions and group-filtered views (slot-preserving subset reorder for filtered groups), complete with edge auto-scroll, smooth reorder animations, and preserved tap-to-connect and long-press menu interactions.

## 远端唤醒机制与交互优化 (Remote Wake-Up & Interaction Improvements)

- **优化远端屏幕唤醒逻辑**：`ScrcpyController.wakeUpScreen()` 改为直接发送 `KEYCODE_WAKEUP` 按键事件，移除模拟滑动唤醒及恢复前台时的冗余唤醒调用，避免误触远端界面或影响后续触摸事件。
- **远端启动应用展示应用名称**：会话配置中选择与回显远端启动应用时解析并展示应用名称（`应用名 (包名)`），并按显示名称排序，提升选择效率。
- **全局悬浮组件 Miuix 主题对齐**：将调试日志悬浮面板（`DebugLogOverlay`）与设备管理悬浮按钮（`SessionManagementAddFab`）迁移至 Miuix 体系并跟随应用深浅色主题。
- **Wake-Up, Start-App Picker & Miuix Alignment**: Switched `wakeUpScreen()` to send `KEYCODE_WAKEUP` directly instead of synthetic touch swipes (removing redundant foreground-resume wake calls), added app label display/sorting in the remote start-app picker, and aligned `DebugLogOverlay` and `SessionManagementAddFab` with Miuix components and app theme mode.

## 三星 Android 11 编码器栈溢出修复 (Samsung Android 11 Encoder Crash Fix)

- **精简 `scrcpy-server` 启动命令行参数**：在 `buildScrcpyCommand` 中省略与 `scrcpy-server` 默认值一致的冗余参数（如 `log_level=debug`、`stay_awake=false`、`power_off_on_close=false`、`send_*_meta=true`、`send_dummy_byte=true`、`display_id=0`、默认编解码器与码率），将典型 `app_process` 命令行长度控制在 256 字节以内，修复三星 Galaxy A50 等 Android 11 设备媒体框架拷贝 `/proc/self/cmdline` 时触发 `stack corruption detected` 导致投屏失败的问题（[#24](https://github.com/XRSec/Screen-Remote/issues/24)）。
- **Fix Samsung Android 11 Encoder Stack Corruption**: Omit redundant `scrcpy-server` arguments that match upstream defaults in `buildScrcpyCommand`, keeping the typical `app_process` command line under 256 bytes and preventing `stack corruption detected` crashes in Samsung's Android 11 media framework ([#24](https://github.com/XRSec/Screen-Remote/issues/24)).

## 设备管理与主题问题修复 (Session Management & Theme Fixes)

- **修复设备管理界面主题适配**：修复会话管理界面与顶部栏在深色/浅色模式切换时背景和文本色彩未正确跟随的问题，显式接入 `ScreenRemoteMiuixTheme` 并补齐主题语义色彩映射，保证视觉一致性。
- **Fix Theme Switching in Management**: Fixed background and typography color synchronization issues in session management and its top bar during light/dark theme toggles by properly integrating `ScreenRemoteMiuixTheme` with semantic theme tokens.

## dadb 缓存与本地版本自愈 (dadb Cache & Self-healing Versioning)

- **本地版本特征签名校验**：在 `DadbHelperAsset` 中增加本地版本特征签名（`VERSION_CODE_DADB_HELPER_VERSION`）比对机制，在应用跨版本升级、覆盖安装时自动检测并覆写更新 `dadb-helper.jar`，杜绝旧版本残留。
- **日常零冗余 I/O**：同版本运行期间直接复用本地缓存资产，免除进入管理功能时的重复解压与写盘开销。

## 首次安装与引导修复 (First Install & Onboarding Fix)

- **修复全新安装启动白屏**：修复在系统（如 ColorOS 16 / Android 15+ 等）或全新环境中首次安装打开时，因重构遗漏挂载引导欢迎卡片导致全屏背景遮罩卡在顶层的白板（空白）问题。恢复首次启动引导卡片及跳过/完成回调。

## 管理功能与文件浏览性能优化 (File Management & Performance)

- **移除冗余的 Helper 强制推送**：在底层 `dadb` 通道中关闭了每次目录查询前对 `dadb-helper.jar` 的无条件重复推送，仅在远端缺失或版本不匹配时才执行补推，显著消除因网络 I/O 带来的目录加载延迟。
- **本地 Helper 资产内存缓存**：避免每次列出或刷新目录时反复从 APK assets 执行重复解压写盘，降低 I/O 开销。
- **大幅提升目录加载速度**：进入文件管理、多级文件夹上下穿梭的加载体验恢复毫秒级流畅响应。

## 本机无线调试体系与期望状态自愈 (Local ADB & Desired State)

- **独立开关解耦**：开发者选项 (`DEVELOPMENT_SETTINGS_ENABLED`) 与 USB 调试 (`ADB_ENABLED`) 独立受控，开启无线调试绝不暗中强开 USB 调试。
- **动态探测与回环验证**：反射快速探测 Android 11+ TLS 动态端口 `service.adb.tls.port` 与 TCP `service.adb.tcp.port`，结合 `127.0.0.1` 双向 Socket 自检。
- **期望状态对齐 (Desired State Configuration)**：冷启动与 Wi-Fi 网络漫游（`NetworkCallback`）自动对齐系统设置，保持无线调试自愈不断联。
- **开机自启动 (`BootCompletedReceiver`)**：监听 `BOOT_COMPLETED` 广播，重启后无需进入应用即可后台恢复调试环境。
- **即时校验与回弹防护**：开关操作执行实时前置/后置校验，条件未满足或失败立即回弹并提示。
- **Root 辅助与静默提权**：支持 Root 命令原子重启 adbd 重载端口，一键写入 `WRITE_SECURE_SETTINGS`、Android 13+ 受限设置 (`ACCESS_RESTRICTED_SETTINGS`) 与永久授权超时。
- **无障碍授权自动化 (`AdbAuthAccessibilityService`)**：覆盖 AOSP、MIUI/HyperOS、ColorOS、OriginOS、EMUI/HarmonyOS、OneUI 弹窗自动确认，受严格限时安全租期令牌 (`grantAuthPermit`) 保护。

## Miuix 0.9.3 全面重构与 iOS 融合设计系统 (Miuix 0.9.3 & iOS Design System)

- 全面完成从 Material3 向 Miuix 0.9.3 的迁移，覆盖设置、会话管理、设备发现配对与远控管理子页面。
- 列表项高度严格规范为 `40.dp`，开关全量采用 iOS 风格 `IOSSwitch`，操作行采用紧凑状态徽章与显式操作按钮（`配置`、`一键激活`、`前往开启`）。

## 远控交互、媒体与传输优化 (Remote Control & Media Enhancements)

- **scrcpy server 升级至 5.0.1**，同步底层协议与媒体管道。
- **控制消息保序与防抖**：引入协程 Channel FIFO 顺序管道与原子两阶段按键机制，支持鼠标高精度滚轮滑动注入 (`ScrollMessage`) 与控制队列背压防护 (`MAX_PENDING_CONTROL_MESSAGES = 256`)。
- **显示控制与状态解耦**：通知栏下拉、黑屏待机模式与画面镜像完全独立控制，退出远控自动恢复系统屏幕方向 (`SCREEN_ORIENTATION_USER`)。