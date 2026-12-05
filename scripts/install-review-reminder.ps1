# Installs (or removes) the daily "EWL Review Reminder" task that runs scripts/review-reminder.ps1.
# Run it yourself in PowerShell, from the app folder:
#   powershell -ExecutionPolicy Bypass -File scripts\install-review-reminder.ps1 -BackupFolder "D:\EWL backup" -At 07:30
#   powershell -ExecutionPolicy Bypass -File scripts\install-review-reminder.ps1 -Uninstall
# The task runs only while you are signed in, and catches up after the laptop wakes if 07:30 was missed.
param(
    [string]$BackupFolder,
    [string]$At = "07:30",
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
$taskName = "EWL Review Reminder"

if ($Uninstall) {
    if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        Write-Host "Đã gỡ tác vụ '$taskName'."
    } else {
        Write-Host "Chưa có tác vụ '$taskName'."
    }
    exit 0
}

if (-not $BackupFolder) { Write-Host "Thiếu -BackupFolder (thư mục chứa file english-work-life-backup-*.json)." -ForegroundColor Red; exit 1 }
$BackupFolder = $BackupFolder.Trim('"')
if (-not (Test-Path -LiteralPath $BackupFolder -PathType Container)) { Write-Host "Không thấy thư mục '$BackupFolder'." -ForegroundColor Red; exit 1 }
$time = [datetime]::MinValue
if (-not [datetime]::TryParseExact($At, "HH:mm", $null, [System.Globalization.DateTimeStyles]::None, [ref]$time)) {
    Write-Host "Giờ không hợp lệ: '$At' (dạng HH:mm, ví dụ 07:30)." -ForegroundColor Red; exit 1
}

$script = Join-Path $PSScriptRoot "review-reminder.ps1"
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`" -BackupFolder `"$BackupFolder`"" `
    -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -Daily -At $time
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
    -Description "English, Work & Life: nhắc ôn từ vựng mỗi ngày." -Force | Out-Null
Write-Host "Đã cài tác vụ '$taskName': mỗi ngày lúc $At, đọc sao lưu trong '$BackupFolder'."
Write-Host "Thử ngay: powershell -ExecutionPolicy Bypass -File scripts\review-reminder.ps1 -BackupFolder `"$BackupFolder`""
