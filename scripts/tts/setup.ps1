# One-time setup for the local Kokoro voice (no Docker):
#   creates .venv-tts, installs packages (~60 MB) and downloads the model (~120 MB) into scripts/tts/models.
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File scripts\tts\setup.ps1
# Optional local Whisper speech-to-text (CPU): add  -Whisper  (packages ~100 MB + model: small.en ~465 MB, or base.en ~140 MB on slow CPUs).
#   Pick the model with -WhisperModel base.en|small.en; the choice is saved in scripts/tts/models/whisper/MODEL.
param([switch]$Whisper, [string]$WhisperModel = "small.en")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$venv = Join-Path $root ".venv-tts"
$models = Join-Path $PSScriptRoot "models"

if (-not (Test-Path (Join-Path $venv "Scripts\python.exe"))) {
    Write-Host "Tao moi truong Python .venv-tts ..."
    python -m venv $venv
}
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install --upgrade pip --quiet
& $py -m pip install -r (Join-Path $PSScriptRoot "requirements.txt") --quiet

New-Item -ItemType Directory -Force $models | Out-Null
$base = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
foreach ($f in "kokoro-v1.0.int8.onnx", "voices-v1.0.bin") {
    $dest = Join-Path $models $f
    if (-not (Test-Path $dest)) {
        Write-Host "Tai $f ..."
        Invoke-WebRequest "$base/$f" -OutFile $dest -UseBasicParsing
    }
}
if ($Whisper) {
    Write-Host "Cai faster-whisper ..."
    & $py -m pip install -r (Join-Path $PSScriptRoot "requirements-whisper.txt") --quiet
    Write-Host "Tai model Whisper $WhisperModel ..."
    & $py -c "from faster_whisper.utils import download_model; print(download_model('$WhisperModel', cache_dir=r'$models\whisper'))"
    Set-Content -Path (Join-Path $models "whisper\MODEL") -Value $WhisperModel -Encoding ascii
}
Write-Host "Xong. Chay thu: $py scripts\tts\kokoro_server.py"
