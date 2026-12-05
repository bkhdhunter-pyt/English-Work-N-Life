# Shows a Windows notification "Có N từ cần ôn" when the newest auto-backup has vocabulary due for review.
# Clicking the notification opens the app at /vocab (the app is started first if it isn't running).
# Run daily by the "EWL Review Reminder" scheduled task (scripts/install-review-reminder.ps1), or by hand to test:
#   powershell -ExecutionPolicy Bypass -File scripts\review-reminder.ps1 -BackupFolder "D:\EWL backup"
param(
    [Parameter(Mandatory = $true)][string]$BackupFolder
)

$ErrorActionPreference = "Stop"
$logDir = Join-Path $env:LOCALAPPDATA "EWL"
$log = Join-Path $logDir "review-reminder.log"

function Write-Log([string]$msg) {
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
    Add-Content -Path $log -Value ("{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $msg) -Encoding UTF8
}

try {
    $file = Get-ChildItem -Path $BackupFolder -Filter "english-work-life-backup-*.json" -File -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1
    if (-not $file) { Write-Log "Không thấy file sao lưu trong '$BackupFolder'."; exit 0 }

    # Same rule as countDueInBackup (src/lib/review-reminder.ts): due <= now, the 3 most overdue words.
    # JavaScriptSerializer with a large limit: backups with lessons can be several MB.
    Add-Type -AssemblyName System.Web.Extensions
    $json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
    $json.MaxJsonLength = [int]::MaxValue
    $backup = $json.DeserializeObject([System.IO.File]::ReadAllText($file.FullName, [System.Text.Encoding]::UTF8))
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $vocab = @()
    if ($backup -and $backup.ContainsKey("data") -and $backup["data"].ContainsKey("vocab")) { $vocab = @($backup["data"]["vocab"]) }
    $due = @($vocab | Where-Object { $_ -is [System.Collections.IDictionary] -and $_.ContainsKey("due") -and [double]$_["due"] -le $now } |
        Sort-Object { [double]$_["due"] })
    if ($due.Count -eq 0) { Write-Log "$($file.Name): không có từ đến hạn."; exit 0 }

    $words = ($due | Select-Object -First 3 | ForEach-Object { "$($_["text"])" }) -join ", "
    Write-Log "$($file.Name): $($due.Count) từ cần ôn ($words)."

    # Make sure the app is up so the notification's link works.
    & (Join-Path $PSScriptRoot "launch.ps1") -NoBrowser

    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
    $esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
    $xml = @"
<toast activationType="protocol" launch="http://localhost:3210/vocab" scenario="reminder">
  <visual>
    <binding template="ToastGeneric">
      <text>English, Work &amp; Life</text>
      <text>$(& $esc "Có $($due.Count) từ cần ôn: $words")</text>
    </binding>
  </visual>
  <actions>
    <action content="Ôn ngay" activationType="protocol" arguments="http://localhost:3210/vocab" />
    <action content="Để sau" activationType="system" arguments="dismiss" />
  </actions>
</toast>
"@
    $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
    $doc.LoadXml($xml)
    # Windows PowerShell's own app id: toasts need a registered app, and this one always exists.
    $appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($doc))
}
catch {
    Write-Log "Lỗi: $($_.Exception.Message)"
    exit 1
}
