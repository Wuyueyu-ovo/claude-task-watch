param(
    [string]$Title = "Claude Code",
    [string]$Message = "Done"
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.TopMost = $true
$form.ShowInTaskbar = $false
$form.Size = New-Object System.Drawing.Size(720, 220)
$form.BackColor = [System.Drawing.Color]::FromArgb(38, 94, 153)
$form.Opacity = 1.0

$screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form.Location = New-Object System.Drawing.Point(($screen.Right - 736), ($screen.Bottom - 236))

# Double buffered for smooth painting
$form.GetType().InvokeMember('DoubleBuffered',
    [System.Reflection.BindingFlags]::SetProperty -bor
    [System.Reflection.BindingFlags]::Instance -bor
    [System.Reflection.BindingFlags]::NonPublic,
    $null, $form, $true)

$form.Add_Paint({
    param($sender, $e)
    $g = $e.Graphics
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $rect = New-Object System.Drawing.Rectangle(4, 4, ($form.Width - 8), ($form.Height - 8))

    # Rounded rect background
    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 38, 94, 153))
    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(100, 255, 255, 255), 1)
    $radius = 20
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc($rect.X, $rect.Y, $radius, $radius, 180, 90)
    $path.AddArc($rect.Right - $radius, $rect.Y, $radius, $radius, 270, 90)
    $path.AddArc($rect.Right - $radius, $rect.Bottom - $radius, $radius, $radius, 0, 90)
    $path.AddArc($rect.X, $rect.Bottom - $radius, $radius, $radius, 90, 90)
    $path.CloseFigure()
    $g.FillPath($bgBrush, $path)
    $g.DrawPath($borderPen, $path)

    # Title
    $titleFont = New-Object System.Drawing.Font('Segoe UI', 20, [System.Drawing.FontStyle]::Bold)
    $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
    $g.DrawString([char]::ConvertFromUtf32(0x1F916) + '  ' + $Title, $titleFont, $titleBrush, 36, 28)

    # Separator
    $sepPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(80, 255, 255, 255), 1)
    $g.DrawLine($sepPen, 36, 80, ($form.Width - 36), 80)

    # Message
    $msgFont = New-Object System.Drawing.Font('Segoe UI', 15)
    $msgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 230, 230, 230))
    $msgRect = New-Object System.Drawing.RectangleF(36, 96, ($form.Width - 72), 100)
    $g.DrawString($Message, $msgFont, $msgBrush, $msgRect)

    # Close hint
    $hintFont = New-Object System.Drawing.Font('Segoe UI', 10)
    $hintBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(160, 255, 255, 255))
    $g.DrawString("click to close", $hintFont, $hintBrush, ($form.Width - 130), 18)

    $bgBrush.Dispose(); $borderPen.Dispose(); $sepPen.Dispose()
    $titleFont.Dispose(); $titleBrush.Dispose(); $msgFont.Dispose(); $msgBrush.Dispose()
    $hintFont.Dispose(); $hintBrush.Dispose(); $path.Dispose()
})

# Click anywhere to close
$form.Add_MouseClick({ $form.Close() })

[void]$form.ShowDialog()
$form.Dispose()
