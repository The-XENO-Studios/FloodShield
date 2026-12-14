# Sets up the Python environment for the FloodShield AI pipeline.
# Everything lives on drive D (drive C is almost full): Python itself, the package cache and the venv.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File D:\Competition\Aethermind\lab\pipeline\setup.ps1

$ErrorActionPreference = "Stop"
$lab = Split-Path $PSScriptRoot -Parent
$uv = Join-Path $lab "tools\uv\bin\uv.exe"

$env:UV_CACHE_DIR = "D:\tmp\uv-cache"
$env:UV_PYTHON_INSTALL_DIR = Join-Path $lab "tools\python"
$env:TEMP = "D:\tmp"; $env:TMP = "D:\tmp"

Set-Location $PSScriptRoot
& $uv python install 3.12
& $uv venv --python 3.12 .venv
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

# PyTorch built for CUDA 12.8, the first CUDA version that supports RTX 50-series (Blackwell) cards
& $uv pip install --python $py torch torchvision --index-url https://download.pytorch.org/whl/cu128

# Radar, maps and the segmentation model
& $uv pip install --python $py -r requirements.txt

& $py -c "import torch; print('torch', torch.__version__, '| cuda', torch.cuda.is_available(), '|', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'no GPU')"
