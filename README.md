# Claude Code Task Watch

Claude Code CLI 任务监控器 — 任务完成时自动弹窗通知，让你不用一直盯着终端。

## 功能

- 🔔 **自动弹窗通知** — Claude Code 任务完成时，Windows 桌面弹出通知
- 📊 **实时状态监控** — 可选的 stream-json 模式，实时显示任务进度
- 🛠️ **一键安装** — `node setup.js` 自动配置 hook，无需手动改设置
- 📋 **事件日志** — 记录所有 hook 事件，方便回溯

## 快速开始

```bash
# 1. 安装配置（只需运行一次）
node setup.js

# 2. 测试通知是否正常
node test/test-notify.js

# 3. 正常使用 Claude Code，任务完成时会自动弹窗
claude
```

## 工作原理

利用 Claude Code 的 **hook 机制**：

```
你正常使用 claude → Claude 执行任务 → 任务完成 → 触发 Notification hook → 弹窗通知
```

具体来说：
1. `setup.js` 在 `~/.claude/settings.json` 中注册一个 `Notification` hook
2. 每当 Claude Code 完成任务并等待输入时，自动调用 `src/hooks/notify-hook.js`
3. 该脚本从 stdin 读取事件数据，调用 Windows 原生通知 API 弹窗

## 使用方式

### 模式一：Hook 通知（推荐）

最简单的方式，配置一次后自动生效：

```bash
# 安装
node setup.js

# 然后正常用 claude 就行，完成后会自动弹窗
claude
```

### 模式二：主动监控（可选）

如果你想在脚本中启动 Claude 并实时跟踪状态：

```bash
# 启动一个任务并监控
node src/monitor.js run "帮我重构 src/utils.js"

# 检查当前配置状态
node src/monitor.js

# 手动测试通知
node src/monitor.js test
```

主动监控模式会显示：
- 🤔 思考中...
- 🔧 调用工具: Write, Bash...
- 💬 输出内容...
- ✅ 任务完成（弹窗通知）

## 文件结构

```
codeing_task_watch/
├── README.md                   # 本文件
├── package.json
├── setup.js                    # 一键安装脚本
├── src/
│   ├── monitor.js              # 主入口（状态检查 + 主动监控）
│   ├── hooks/
│   │   └── notify-hook.js      # Notification hook 处理器
│   ├── notifier/
│   │   └── windows.js          # Windows 通知封装
│   └── watcher/
│       └── stream-parser.js    # stream-json 解析器
└── test/
    └── test-notify.js          # 通知测试
```

## 通知方式

按优先级自动选择：

| 方式 | 效果 | 要求 |
|------|------|------|
| BurntToast | Win10/11 原生 Toast，最美观 | 需安装 PowerShell 模块 |
| Windows Toast | 系统级 Toast 通知 | Win10+ |
| BalloonTip | 气泡通知 | 所有 Windows 版本 |

### 安装 BurntToast（可选，推荐）

```powershell
# 以管理员权限运行 PowerShell
Install-Module -Name BurntToast -Force
```

## 卸载

从 `~/.claude/settings.json` 中删除 `hooks.Notification` 配置即可。

或者手动编辑：
```bash
# 打开配置文件
notepad ~/.claude/settings.json

# 删除 hooks.Notification 中包含 notify-hook.js 的条目
```

## 常见问题

**Q: 通知没有弹出来？**
- 运行 `node test/test-notify.js` 测试
- 检查 Windows 通知中心是否开启了 PowerShell/应用通知
- 检查是否开启了"专注助手"（会静默通知）

**Q: 能监控已经在运行的 Claude Code 会话吗？**
- 如果该会话启动前已配置 hook，可以
- 如果是之后配置的，需要重启 Claude Code 会话

**Q: 能自定义通知内容吗？**
- 编辑 `src/hooks/notify-hook.js` 中的 `extractSummary` 函数

## License

MIT
