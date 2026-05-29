#!/usr/bin/env node

/**
 * Claude Code Notification Hook 处理器
 *
 * 当 Claude Code 完成任务并等待用户输入时，此脚本被自动调用。
 * 从 stdin 读取 hook 事件 JSON，提取信息后弹出 Windows 通知。
 *
 * 安装方式：运行 `node setup.js` 自动配置，或手动在 settings.json 中添加 hook。
 */

const { notifyAsync } = require("../notifier/windows");
const fs = require("fs");
const path = require("path");

const DEBUG_LOG = path.join(__dirname, "../../logs/hook-debug.log");

function debug(msg) {
  try {
    const dir = path.dirname(DEBUG_LOG);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(DEBUG_LOG, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

/**
 * 从 hook 事件 JSON 中提取摘要信息
 */
function extractSummary(hookData) {
  const summary = {
    title: "Claude Code",
    message: "任务已完成，等待你的输入",
    sessionId: null,
    toolName: null,
    timestamp: new Date().toLocaleTimeString("zh-CN"),
  };

  try {
    if (!hookData || typeof hookData !== "object") return summary;

    // 提取 session 信息
    if (hookData.session_id) summary.sessionId = hookData.session_id;

    // Notification hook 的 payload
    if (hookData.message) {
      summary.message = truncate(hookData.message, 200);
    }

    // 如果有 tool 信息（PostToolUse 场景）
    if (hookData.tool_name) {
      summary.toolName = hookData.tool_name;
      summary.title = `Claude Code — ${hookData.tool_name}`;
    }

    // Stop hook 场景 — 包含 last_assistant_message
    if (hookData.last_assistant_message) {
      summary.message = truncate(hookData.last_assistant_message, 200);
    } else if (hookData.stop_reason) {
      summary.message = `任务结束 (${hookData.stop_reason})`;
    }

    // 通用：如果有 content/text 字段
    if (!hookData.message && hookData.content) {
      summary.message = truncate(
        typeof hookData.content === "string"
          ? hookData.content
          : JSON.stringify(hookData.content),
        200
      );
    }
  } catch {
    // 解析失败用默认值
  }

  return summary;
}

function truncate(str, max) {
  if (!str) return "";
  str = String(str).replace(/\n/g, " ").trim();
  return str.length > max ? str.slice(0, max) + "..." : str;
}

/**
 * 主逻辑：从 stdin 读取 JSON 并发送通知
 */
async function main() {
  debug("=== hook 被调用 ===");
  debug("环境变量: " + JSON.stringify({
    CLAUDE_NOTIFICATION: process.env.CLAUDE_NOTIFICATION,
    CLAUDE_TOOL_NAME: process.env.CLAUDE_TOOL_NAME,
    CLAUDE_SESSION_ID: process.env.CLAUDE_SESSION_ID,
  }));
  debug("stdin.isTTY: " + process.stdin.isTTY);
  debug("argv: " + JSON.stringify(process.argv));

  let inputData = "";

  // 如果有命令行参数，也作为消息（用于手动测试）
  if (process.argv.length > 2) {
    const msg = process.argv.slice(2).join(" ");
    await notifyAsync("Claude Code", msg);
    process.exit(0);
  }

  // 检查环境变量（Claude Code 可能通过环境变量传递信息）
  const envNotification = process.env.CLAUDE_NOTIFICATION;
  if (envNotification) {
    debug("从环境变量获取通知: " + envNotification);
    await notifyAsync("Claude Code", envNotification);
    process.exit(0);
  }

  // 从 stdin 读取（Claude Code hook 通过 stdin 传 JSON）
  if (process.stdin.isTTY) {
    // 无 stdin 数据，直接用默认消息
    debug("无 stdin 数据，发送默认通知");
    await notifyAsync("Claude Code", "任务已完成，等待你的输入");
    process.exit(0);
  }

  process.stdin.setEncoding("utf8");

  for await (const chunk of process.stdin) {
    inputData += chunk;
  }

  debug("stdin 数据: " + inputData.slice(0, 500));

  let hookData = null;
  if (inputData.trim()) {
    try {
      hookData = JSON.parse(inputData);
    } catch {
      // 非 JSON 输入，当纯文本处理
      hookData = { message: inputData.trim() };
    }
  }

  const summary = extractSummary(hookData);
  debug("提取摘要: " + JSON.stringify(summary));

  // 添加时间戳
  const fullMessage = `[${summary.timestamp}] ${summary.message}`;

  const ok = await notifyAsync(summary.title, fullMessage);
  debug("通知结果: " + ok);

  if (!ok) {
    // 通知失败时，回退到控制台输出（至少能看到）
    console.log(`\n🔔 ${summary.title}: ${fullMessage}\n`);
  }
}

main().catch((err) => {
  console.error("[notify-hook] 未捕获错误:", err);
  process.exit(1);
});
