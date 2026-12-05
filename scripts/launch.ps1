# Starts English, Work & Life on this computer (if not already running) and opens it in the browser.
# Used by the desktop shortcut; see scripts/install-shortcut.ps1.
#   -Path /vocab   open that page instead of the home page
#   -NoBrowser     only make sure the app is running (used by scripts/review-reminder.ps1)
param(
    [string]$Path = "/",
    [switch]$NoBrowser
)

$root = Split-Path -Parent $PSScriptRoot
$port = 3210
$url = "http://localhost:$port"

function Test-PortUp([int]$p) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { return $client.ConnectAsync("127.0.0.1", $p).Wait(500) -and $client.Connected }
    catch { return $false }
    finally { $client.Dispose() }
}
function Test-AppUp { Test-PortUp $port }

# Local Kokoro voice (installed by scripts/tts/setup.ps1): start it in a minimized window if it isn't running.
$ttsPython = Join-Path $root ".venv-tts\Scripts\python.exe"
$ttsModel = Join-Path $root "scripts\tts\models\kokoro-v1.0.int8.onnx"
if ((Test-Path $ttsPython) -and (Test-Path $ttsModel) -and -not (Test-PortUp 8880)) {
    Start-Process cmd.exe -WindowStyle Minimized -ArgumentList "/k title English Work and Life - TTS && cd /d `"$root`" && `"$ttsPython`" scripts\tts\kokoro_server.py"
}

if (-not (Test-AppUp)) {
    if (-not (Test-Path (Join-Path $root "node_modules"))) {
        Start-Process cmd.exe -ArgumentList "/c title Cai dat English Work and Life && cd /d `"$root`" && npm install" -Wait
    }
    # A minimized console runs the server; closing that window stops the app.
    # -H 127.0.0.1: only this laptop can open the app (not other devices on the same Wi-Fi). Phones use Tailscale: docs/phone-access.md.
    Start-Process cmd.exe -WindowStyle Minimized -ArgumentList "/k title English Work and Life - dong cua so nay de tat app && cd /d `"$root`" && npm run dev -- -H 127.0.0.1 -p $port"
    for ($i = 0; $i -lt 90 -and -not (Test-AppUp); $i++) { Start-Sleep -Milliseconds 500 }
    if (-not (Test-AppUp)) {
        Add-Type -AssemblyName PresentationFramework
        [System.Windows.MessageBox]::Show("App chưa khởi động được. Mở cửa sổ 'English Work and Life' trên thanh tác vụ để xem lỗi. Nếu đang có một 'npm run dev' khác chạy trong thư mục dự án, hãy tắt nó rồi mở lại.", "English, Work & Life") | Out-Null
        exit 1
    }
    Start-Sleep -Seconds 1
}

if ($NoBrowser) { exit 0 }
if (-not $Path.StartsWith("/")) { $Path = "/$Path" }
Start-Process "$url$Path"
