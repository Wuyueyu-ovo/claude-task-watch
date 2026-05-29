#!/usr/bin/env node
/**
 * Claude Code Task Watch — 一键安装脚本
 *
 * 自动将 Notification hook 配置注入 ~/.claude/settings.json
 * 运行：node setup.js
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

const SETTINGS_PATH = path.join(os.homedir(), ".claude", "settings.json");
const HOOK_SCRIPT = path
  .join(__dirname, "src", "hooks", "notify-hook.js")
  .replace(/\\/g, "/");

function main() {
  console.log("╔══════════════════════════════════════╗");
  console.log("║  Claude Code Task Watch — 安装程序   ║");
  console.log("╚══════════════════════════════════════╝\n");

  // 1. 检查 settings.json
  if (!fs.existsSync(SETTINGS_PATH)) {
    console.error(`❌ 未找到 ${SETTINGS_PATH}`);
    console.error("   请先运行 claude 至少一次以生成配置文件");
    process.exit(1);
  }

  // 2. 读取现有配置
  let settings;
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, "utf8");
    settings = JSON.parse(raw);
  } catch (err) {
    console.error(`❌ 解析 settings.json 失败: ${err.message}`);
    process.exit(1);
  }

  // 3. 检查是否已配置（检查所有 hook 事件）
  const allHooks = settings.hooks || {};
  let alreadyInstalled = false;
  for (const eventName of Object.keys(allHooks)) {
    const entries = allHooks[eventName] || [];
    if (entries.some((h) => {
      const cmds = h.hooks || [h];
      return cmds.some((c) => c.command && c.command.includes("notify-hook.js"));
    })) {
      alreadyInstalled = true;
      break;
    }
  }

  if (alreadyInstalled) {
    console.log("✅ hook 已安装，无需重复配置");
    console.log(`   hook 脚本: ${HOOK_SCRIPT}`);
    return;
  }

  // 4. 注入 Stop hook 配置
  if (!settings.hooks) settings.hooks = {};
  if (!settings.hooks.Stop) settings.hooks.Stop = [];

  settings.hooks.Stop.push({
    matcher: "",
    hooks: [
      {
        type: "command",
        command: `node "${HOOK_SCRIPT}"`,
      },
    ],
  });

  // 5. 写回
  try {
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), "utf8");
    console.log("✅ Notification hook 配置成功！");
  } catch (err) {
    console.error(`❌ 写入 settings.json 失败: ${err.message}`);
    process.exit(1);
  }

  console.log("\n配置详情:");
  console.log(`  配置文件: ${SETTINGS_PATH}`);
  console.log(`  hook 脚本: ${HOOK_SCRIPT}`);
  console.log("\n使用方式:");
  console.log("  1. 打开终端，运行 claude");
  console.log("  2. 正常使用，让 Claude 执行任务");
  console.log("  3. 任务完成时会自动弹出 Windows 通知\n");
  console.log("测试通知:");
  console.log("  node test/test-notify.js\n");
}

main();
