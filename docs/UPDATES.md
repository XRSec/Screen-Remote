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
