#!/usr/bin/env node
/**
 * Claude Code stream-json 监控器
 *
 * 以 -p 模式启动 Claude Code，解析 NDJSON 流，实时跟踪任务状态。
 * 任务完成时触发 Windows 通知。
 *
 * 用法：
 *   node src/watcher/stream-parser.js "你的提示词"
 *   node src/watcher/stream-parser.js --session-id xxx "继续之前的任务"
 */

const { spawn } = require("child_process");
const { notifyAsync } = require("../notifier/windows");
const readline = require("readline");

// 任务状态
const State = {
  IDLE: "idle",
  THINKING: "thinking",
  TOOL_USE: "tool_use",
  STREAMING: "streaming",
  COMPLETE: "complete",
  ERROR: "error",
};

class TaskWatcher {
  constructor(options = {}) {
    this.state = State.IDLE;
    this.prompt = options.prompt || "";
    this.sessionId = options.sessionId || null;
    this.model = options.model || null;
    this.onStateChange = options.onStateChange || (() => {});
    this.onEvent = options.onEvent || (() => {});
    this.toolCalls = [];
    this.startTime = null;
    this.endTime = null;
    this.result = null;
  }

  /**
   * 启动监控
   */
  async start() {
    const args = ["-p", this.prompt, "--output-format", "stream-json", "--verbose"];

    if (this.sessionId) {
      args.push("--resume", this.sessionId);
    }
    if (this.model) {
      args.push("--model", this.model);
    }

    console.log(`[watcher] 启动 Claude Code，提示词: "${truncate(this.prompt, 60)}"`);
    console.log(`[watcher] 参数: ${args.join(" ")}`);

    this.startTime = Date.now();
    this.setState(State.THINKING);

    return new Promise((resolve, reject) => {
      const proc = spawn("claude", args, {
        stdio: ["pipe", "pipe", "pipe"],
        shell: true,
        windowsHide: false,
      });

      // 解析 stdout NDJSON 流
      const rl = readline.createInterface({ input: proc.stdout });
      rl.on("line", (line) => this.handleLine(line));

      // stderr 用于调试
      proc.stderr.on("data", (data) => {
        const msg = data.toString().trim();
        if (msg) console.error(`[watcher:stderr] ${msg}`);
      });

      proc.on("close", async (code) => {
        this.endTime = Date.now();
        const elapsed = ((this.endTime - this.startTime) / 1000).toFixed(1);

        if (this.state !== State.ERROR) {
          this.setState(State.COMPLETE);
        }

        console.log(`\n[watcher] 任务结束，耗时 ${elapsed}s，退出码 ${code}`);

        // 发送完成通知
        const title = code === 0 ? "Claude Code 任务完成" : "Claude Code 任务异常";
        const msg = this.buildSummary(elapsed);
        await notifyAsync(title, msg);

        resolve({
          state: this.state,
          elapsed: parseFloat(elapsed),
          code,
          toolCalls: this.toolCalls,
          result: this.result,
        });
      });

      proc.on("error", async (err) => {
        this.setState(State.ERROR);
        console.error(`[watcher] 进程错误: ${err.message}`);
        await notifyAsync("Claude Code 启动失败", err.message);
        reject(err);
      });
    });
  }

  /**
   * 处理一行 NDJSON
   */
  handleLine(line) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return; // 非 JSON 行，跳过
    }

    this.onEvent(event);

    switch (event.type) {
      case "assistant":
        // Claude 正在生成内容
        if (this.state === State.THINKING || this.state === State.TOOL_USE) {
          this.setState(State.STREAMING);
        }
        this.printContent(event);
        break;

      case "tool_use":
        // 正在调用工具
        this.setState(State.TOOL_USE);
        this.toolCalls.push({
          name: event.name || event.tool_name,
          input: event.input,
          timestamp: Date.now(),
        });
        console.log(`\n[watcher] 🔧 调用工具: ${event.name || event.tool_name}`);
        break;

      case "tool_result":
        // 工具返回结果
        console.log(
          `[watcher] ✅ 工具完成: ${event.name || event.tool_name} (${truncate(
            JSON.stringify(event.result || event.content || ""),
            80
          )})`
        );
        break;

      case "result":
        // 最终结果
        this.result = event;
        if (event.subtype === "error" || event.is_error) {
          this.setState(State.ERROR);
          console.error(`[watcher] ❌ 任务出错: ${event.error || event.content}`);
        } else {
          this.setState(State.COMPLETE);
          console.log(`[watcher] ✅ 任务完成`);
        }
        break;

      case "system":
        // 系统消息
        if (event.subtype === "init") {
          console.log(`[watcher] 会话初始化: ${event.session_id || "unknown"}`);
        }
        break;

      default:
        // 其他事件类型
        break;
    }
  }

  /**
   * 打印 assistant 输出内容
   */
  printContent(event) {
    const content = event.content || event.message?.content;
    if (typeof content === "string") {
      process.stdout.write(content);
    } else if (Array.isArray(content)) {
      for (const block of content) {
        if (block.type === "text") {
          process.stdout.write(block.text);
        }
      }
    }
  }

  /**
   * 构建完成摘要
   */
  buildSummary(elapsed) {
    const parts = [`耗时 ${elapsed}s`];
    if (this.toolCalls.length > 0) {
      parts.push(`调用了 ${this.toolCalls.length} 个工具`);
    }
    if (this.state === State.ERROR) {
      parts.push("执行出错");
    }
    return parts.join("，");
  }

  setState(newState) {
    const old = this.state;
    this.state = newState;
    if (old !== newState) {
      this.onStateChange(newState, old);
    }
  }
}

function truncate(str, max) {
  if (!str) return "";
  str = String(str);
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + "...";
}

// --- CLI 入口 ---

async function main() {
  const args = process.argv.slice(2);
  let prompt = "";
  let sessionId = null;
  let model = null;

  // 解析参数
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--session-id" && args[i + 1]) {
      sessionId = args[++i];
    } else if (args[i] === "--model" && args[i + 1]) {
      model = args[++i];
    } else if (!args[i].startsWith("-")) {
      prompt = args[i];
    }
  }

  if (!prompt) {
    console.error("用法: node stream-parser.js [--session-id ID] [--model MODEL] \"提示词\"");
    process.exit(1);
  }

  const watcher = new TaskWatcher({
    prompt,
    sessionId,
    model,
    onStateChange: (newState, oldState) => {
      // 可以在这里做额外的状态变化处理
    },
  });

  await watcher.start();
}

// 导出供外部使用
module.exports = { TaskWatcher, State };

// 直接运行时执行 main
if (require.main === module) {
  main().catch((err) => {
    console.error("[watcher] 致命错误:", err.message);
    process.exit(1);
  });
}
