# Runs one or more training experiments with the drive-D caches set, logging each to results/experiments/logs/.
# Each argument is one quoted set of train.py options, e.g.
#   powershell -ExecutionPolicy Bypass -File exp.ps1 "--name a-base-s1 --group a-base --seed 1 --epochs 80"
# Set $env:FM_VENV='.venv-tt' first to run in the TerraTorch environment (TerraMind models).
$env:TEMP = 'D:\tmp'; $env:TMP = 'D:\tmp'
$env:HF_HOME = 'D:\tmp\hf-cache'; $env:TORCH_HOME = 'D:\tmp\torch-cache'
$env:UV_CACHE_DIR = 'D:\tmp\uv-cache'; $env:PIP_CACHE_DIR = 'D:\tmp\pip-cache'
Set-Location $PSScriptRoot
$venv = if ($env:FM_VENV) { $env:FM_VENV } else { '.venv' }
$logs = Join-Path $PSScriptRoot 'results\experiments\logs'
New-Item -ItemType Directory -Force $logs | Out-Null
foreach ($run in $args) {
    $opts = $run -split ' '
    $name = $opts[[array]::IndexOf($opts, '--name') + 1]
    Write-Output "=== $name : $run"
    & ".\$venv\Scripts\python.exe" -m floodmodel.train @opts 2>&1 | ForEach-Object { "$_" } | Tee-Object -FilePath (Join-Path $logs "$name.log") | Select-Object -Last 2
}
