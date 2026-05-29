/**
 * Windows 原生通知模块
 *
 * 通知方式（按可靠性排序）：
 * 1. MessageBox 弹窗 — 最可靠，必弹
 * 2. BurntToast — 美观的 Toast（需安装）
 * 3. 原生 Toast API — 系统级 Toast
 * 4. BalloonTip — 气泡通知
 */

const { execSync, exec } = require("child_process");
const path = require("path");

/**
 * 检测可用的通知方式
 * @returns {'popup'|'messagebox'|'burnttoast'|'toast'|'balloon'}
 */
function detectMethod() {
  return "popup";
}

/**
 * 发送自定义深色浮窗通知（WinForms 自绘）
 */
function sendPopup(title, message) {
  const scriptPath = path.join(__dirname, "popup.ps1");
  const safeTitle = title.replace(/"/g, "'");
  const safeMsg = message.replace(/"/g, "'");
  try {
    execSync(
      `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -Title "${safeTitle}" -Message "${safeMsg}"`,
      { stdio: "pipe", timeout: 15000, windowsHide: true }
    );
    return true;
  } catch (err) {
    console.error("[notify] popup 失败，回退到 MessageBox:", err.message);
    return sendMessageBox(title, message);
  }
}

/**
 * 发送 MessageBox 弹窗通知（最可靠，兜底）
 */
function sendMessageBox(title, message) {
  const ps = `
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show(${escapePS(message)}, ${escapePS(title)}, 'OK', 'Information')
  `;
  return runPowerShell(ps);
}

/**
 * 发送 BurntToast 通知（最美观）
 */
function sendBurntToast(title, message) {
  const ps = `
    Import-Module BurntToast -ErrorAction Stop
    New-BurntToastNotification -Text ${escapePS(title)}, ${escapePS(message)}
  `;
  return runPowerShell(ps);
}

/**
 * 发送原生 Windows Toast 通知（Win10+）
 */
function sendToast(title, message, appId = "Claude Task Watch") {
  const ps = `
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

    $template = @"
<toast duration="long">
  <visual>
    <binding template="ToastGeneric">
      <text>${escapeXml(title)}</text>
      <text>${escapeXml(message)}</text>
    </binding>
  </visual>
  <audio src="ms-winsoundevent:Notification.Looping.Alarm" loop="false"/>
</toast>
"@

    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml($template)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier(${escapePS(appId)}).Show($toast)
  `;
  return runPowerShell(ps);
}

/**
 * 发送 BalloonTip 气泡通知（兼容旧系统）
 */
function sendBalloon(title, message) {
  const ps = `
    Add-Type -AssemblyName System.Windows.Forms
    $balloon = New-Object System.Windows.Forms.NotifyIcon
    $balloon.Icon = [System.Drawing.SystemIcons]::Information
    $balloon.BalloonTipTitle = ${escapePS(title)}
    $balloon.BalloonTipText = ${escapePS(message)}
    $balloon.Visible = $true
    $balloon.ShowBalloonTip(8000)
    Start-Sleep -Seconds 2
  `;
  return runPowerShell(ps);
}

/**
 * 发送通知（自动选择最佳方式）
 */
function notify(title, message, method) {
  const m = method || detectMethod();
  switch (m) {
    case "popup":
      return sendPopup(title, message);
    case "messagebox":
      return sendMessageBox(title, message);
    case "burnttoast":
      return sendBurntToast(title, message);
    case "toast":
      return sendToast(title, message);
    case "balloon":
      return sendBalloon(title, message);
    default:
      return sendPopup(title, message);
  }
}

/**
 * 异步发送通知（不阻塞主进程）
 */
function notifyAsync(title, message, method) {
  return new Promise((resolve) => {
    try {
      const m = method || detectMethod();
      let ps;
      switch (m) {
        case "popup": {
          const scriptPath = path.join(__dirname, "popup.ps1");
          const safeTitle = title.replace(/"/g, "'");
          const safeMsg = message.replace(/"/g, "'");
          exec(
            `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -Title "${safeTitle}" -Message "${safeMsg}"`,
            { windowsHide: true, timeout: 15000 },
            (err) => {
              if (err) {
                console.error("[notify] popup 失败，回退 MessageBox");
                sendMessageBox(title, message);
              }
              resolve(true);
            }
          );
          return;
        }
        case "burnttoast":
          ps = `Import-Module BurntToast -ErrorAction Stop; New-BurntToastNotification -Text ${escapePS(title)}, ${escapePS(message)}`;
          break;
        case "toast":
          ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; $x = New-Object Windows.Data.Xml.Dom.XmlDocument; $x.LoadXml('<toast duration="long"><visual><binding template="ToastGeneric"><text>${escapeXml(title)}</text><text>${escapeXml(message)}</text></binding></visual></toast>'); $t = [Windows.UI.Notifications.ToastNotification]::new($x); [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Claude Task Watch").Show($t)`;
          break;
        case "balloon":
          ps = `Add-Type -AssemblyName System.Windows.Forms; $b = New-Object System.Windows.Forms.NotifyIcon; $b.Icon = [System.Drawing.SystemIcons]::Information; $b.BalloonTipTitle = ${escapePS(title)}; $b.BalloonTipText = ${escapePS(message)}; $b.Visible = $true; $b.ShowBalloonTip(8000); Start-Sleep -Seconds 2`;
          break;
        default: {
          const scriptPath = path.join(__dirname, "popup.ps1");
          const safeTitle = title.replace(/"/g, "'");
          const safeMsg = message.replace(/"/g, "'");
          exec(
            `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -Title "${safeTitle}" -Message "${safeMsg}"`,
            { windowsHide: true, timeout: 15000 },
            (err) => {
              if (err) console.error("[notify] popup 失败");
              resolve(!err);
            }
          );
          return;
        }
      }
      exec(`powershell -NoProfile -Command "${ps.replace(/"/g, '\\"')}"`, {
        windowsHide: true,
        timeout: 15000,
      }, (err) => {
        if (err) console.error("[notify] 通知发送失败:", err.message);
        resolve(!err);
      });
    } catch (err) {
      console.error("[notify] 通知异常:", err.message);
      resolve(false);
    }
  });
}

// --- 工具函数 ---

function runPowerShell(script) {
  try {
    execSync(`powershell -NoProfile -Command "${script.replace(/"/g, '\\"')}"`, {
      stdio: "pipe",
      timeout: 15000,
      windowsHide: true,
    });
    return true;
  } catch (err) {
    console.error("[notify] PowerShell 执行失败:", err.message);
    return false;
  }
}

function escapePS(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

module.exports = { notify, notifyAsync, detectMethod };
