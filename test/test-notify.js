#!/usr/bin/env node
/**
 * 测试 Windows 通知功能
 * 运行：node test/test-notify.js
 */

const { notify, notifyAsync, detectMethod } = require("../src/notifier/windows");

async function main() {
  console.log("=== Claude Code Task Watch — 通知测试 ===\n");

  // 1. 检测通知方式
  const method = detectMethod();
  console.log(`检测到通知方式: ${method}\n`);

  // 2. 测试同步通知
  console.log("发送测试通知（同步）...");
  const ok1 = notify("Claude Code Task Watch", "同步通知测试 — 你好！");
  console.log(`结果: ${ok1 ? "✅ 成功" : "❌ 失败"}\n`);

  // 等一下再发第二条
  await new Promise((r) => setTimeout(r, 2000));

  // 3. 测试异步通知
  console.log("发送测试通知（异步）...");
  const ok2 = await notifyAsync(
    "任务完成",
    "你的代码重构已完成，共修改了 12 个文件"
  );
  console.log(`结果: ${ok2 ? "✅ 成功" : "❌ 失败"}\n`);

  // 4. 测试长消息截断
  const longMsg = "A".repeat(500);
  console.log("发送长消息测试（应自动截断）...");
  const ok3 = await notifyAsync("长消息测试", longMsg);
  console.log(`结果: ${ok3 ? "✅ 成功" : "❌ 失败"}\n`);

  console.log("=== 测试完成 ===");
  if (!ok1 && !ok2 && !ok3) {
    console.log("\n⚠️  所有通知均失败，可能的原因:");
    console.log("  1. 系统通知权限被禁用");
    console.log("  2. PowerShell 执行策略限制");
    console.log("  3. 需要以管理员权限运行");
  }
}

main().catch(console.error);
