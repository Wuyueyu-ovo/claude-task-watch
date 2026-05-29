#!/usr/bin/env node
/**
 * Claude Code Task Monitor — 主入口
 *
 * 两种模式：
 * 1. hook 模式（默认）：配置 hook 后被动等待通知
 * 2. 主动监控模式：启动 Claude 并实时解析 stream-json
 *
 * 用法：
 *   node src/monitor.js                       # 检查 hook 状态
 *   node src/monitor.js run "你的提示词"       # 主动监控模式
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

const SETTINGS_PATH = path.join(os.homedir(), ".claude", "settings.json");

function checkHookStatus() {
  console.log("╔══════════════════════════════════════╗");
  console.log("║  Claude Code Task Monitor — 状态检查  ║");
  console.log("╚══════════════════════════════════════╝\n");

  // 1. 检查 settings.json
  if (!fs.existsSync(SETTINGS_PATH)) {
    console.log("❌ 未找到 ~/.claude/settings.json");
    console.log("   请先运行 claude 至少一次\n");
    return false;
  }

  // 2. 检查 hook 配置
  let settings;
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8"));
  } catch {
    console.log("❌ settings.json 解析失败\n");
    return false;
  }

  // 检查所有 hook 事件中是否包含 notify-hook.js
  const allHooks = settings.hooks || {};
  let hasHook = false;
  for (const eventName of Object.keys(allHooks)) {
    const entries = allHooks[eventName] || [];
    if (entries.some((h) => {
      const cmds = h.hooks || [h];
      return cmds.some((c) => c.command && c.command.includes("notify-hook.js"));
    })) {
      hasHook = true;
      break;
    }
  }

  if (hasHook) {
    console.log("✅ Stop hook 已配置");
    console.log("   Claude Code 任务完成时会自动弹窗通知\n");
  } else {
    console.log("⚠️  Stop hook 未配置");
    console.log("   运行 `node setup.js` 进行安装\n");
  }

  // 3. 检查通知方式
  const { detectMethod } = require("./notifier/windows");
  const method = detectMethod();
  const methodNames = {
    messagebox: "MessageBox 弹窗（最可靠）",
    burnttoast: "BurntToast",
    toast: "Windows 原生 Toast",
    balloon: "BalloonTip",
  };
  console.log(`📢 通知方式: ${methodNames[method] || method}`);

  // 4. 检查日志
  const logFile = path.join(__dirname, "../logs/hook-events.jsonl");
  if (fs.existsSync(logFile)) {
    const lines = fs.readFileSync(logFile, "utf8").trim().split("\n").length;
    console.log(`📋 历史事件: ${lines} 条`);
  }

  console.log("");
  return hasHook;
}

async function runMonitor(prompt) {
  const { TaskWatcher } = require("./watcher/stream-parser");

  const watcher = new TaskWatcher({
    prompt,
    onStateChange: (newState, oldState) => {
      const icons = {
        thinking: "🤔",
        tool_use: "🔧",
        streaming: "💬",
        complete: "✅",
        error: "❌",
      };
      console.log(`\n[状态] ${icons[oldState] || oldState} → ${icons[newState] || newState}`);
    },
  });

  const result = await watcher.start();

  console.log("\n--- 监控结果 ---");
  console.log(`状态: ${result.state}`);
  console.log(`耗时: ${result.elapsed}s`);
  console.log(`工具调用: ${result.toolCalls.length} 次`);
  if (result.toolCalls.length > 0) {
    console.log("工具列表:");
    result.toolCalls.forEach((t, i) => {
      console.log(`  ${i + 1}. ${t.name}`);
    });
  }

  return result;
}

// --- CLI ---

async function main() {
  const args = process.argv.slice(2);

  if (args[0] === "run" && args[1]) {
    // 主动监控模式
    const prompt = args.slice(1).join(" ");
    await runMonitor(prompt);
  } else if (args[0] === "test") {
    // 测试通知
    const { notifyAsync } = require("./notifier/windows");
    console.log("发送测试通知...");
    await notifyAsync("Claude Code Task Watch", "测试通知 — 如果你看到这条消息，说明通知功能正常！");
    console.log("✅ 通知已发送");
  } else {
    // 默认：状态检查
    checkHookStatus();
  }
}

main().catch((err) => {
  console.error("错误:", err.message);
  process.exit(1);
});
