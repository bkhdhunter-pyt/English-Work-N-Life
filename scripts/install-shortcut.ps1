# Creates the app icon (scripts/app.ico) and a Desktop + Start Menu shortcut "English, Work & Life".
# Run once:  powershell -ExecutionPolicy Bypass -File scripts\install-shortcut.ps1

Add-Type -AssemblyName System.Drawing
$here = $PSScriptRoot
$icoPath = Join-Path $here "app.ico"

function New-IconPng([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = "AntiAlias"
    $g.TextRenderingHint = "AntiAliasGridFit"
    $g.Clear([System.Drawing.Color]::Transparent)
    $r = [int]($size * 0.22)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0, 0, $r * 2, $r * 2, 180, 90)
    $path.AddArc($size - $r * 2 - 1, 0, $r * 2, $r * 2, 270, 90)
    $path.AddArc($size - $r * 2 - 1, $size - $r * 2 - 1, $r * 2, $r * 2, 0, 90)
    $path.AddArc(0, $size - $r * 2 - 1, $r * 2, $r * 2, 90, 90)
    $path.CloseFigure()
    $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point $size, $size), ([System.Drawing.Color]::FromArgb(20, 184, 166)), ([System.Drawing.Color]::FromArgb(11, 17, 23))
    $g.FillPath($bg, $path)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = "Center"; $fmt.LineAlignment = "Center"
    # Big white "E" on top, orange "W&L" underneath.
    $font = New-Object System.Drawing.Font "Segoe UI", ([float]($size * 0.414)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString("E", $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF 0, ([float](-$size * 0.14)), $size, $size), $fmt)
    $small = New-Object System.Drawing.Font "Segoe UI", ([float]($size * 0.24)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $orange = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(251, 146, 60))
    $g.DrawString("W&L", $small, $orange, (New-Object System.Drawing.RectangleF 0, ([float]($size * 0.20)), $size, $size), $fmt)
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    return , $ms.ToArray()
}

# ICO file with PNG-encoded images (supported since Windows Vista)
$sizes = 256, 64, 48, 32, 16
$pngs = $sizes | ForEach-Object { , (New-IconPng $_) }
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $s = $sizes[$i]; $d = $pngs[$i]
    $w.Write([byte]($(if ($s -ge 256) { 0 } else { $s }))); $w.Write([byte]($(if ($s -ge 256) { 0 } else { $s })))
    $w.Write([byte]0); $w.Write([byte]0); $w.Write([UInt16]1); $w.Write([UInt16]32)
    $w.Write([UInt32]$d.Length); $w.Write([UInt32]$offset)
    $offset += $d.Length
}
foreach ($d in $pngs) { $w.Write($d) }
$w.Flush()
[System.IO.File]::WriteAllBytes($icoPath, $out.ToArray())

$shell = New-Object -ComObject WScript.Shell
$targets = @(
    [Environment]::GetFolderPath("Desktop"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs")
)
foreach ($dir in $targets) {
    $lnk = $shell.CreateShortcut((Join-Path $dir "English, Work & Life.lnk"))
    $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
    $lnk.Arguments = "`"$(Join-Path $here 'launch.vbs')`""
    $lnk.WorkingDirectory = Split-Path -Parent $here
    $lnk.IconLocation = "$icoPath,0"
    $lnk.Description = "Mở app luyện tiếng Anh English, Work & Life"
    $lnk.Save()
    Write-Output "Shortcut: $(Join-Path $dir 'English, Work & Life.lnk')"
}
