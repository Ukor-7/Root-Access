
$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "       ROOT ACCESS - INSTALLER"
Write-Host "======================================" -ForegroundColor Green
Write-Host ""

# Verificar Python
Write-Host "[1/4] Verificando Python..."

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
    throw "Python no esta instalado o no se encuentra en PATH."
}

py -3 --version

# Crear entorno virtual
Write-Host "[2/4] Preparando entorno virtual..."

if (-not (Test-Path ".venv")) {
    py -3 -m venv .venv
}

$python = ".\.venv\Scripts\python.exe"

# Instalar dependencias Python
Write-Host "[3/4] Instalando dependencias Python..."

& $python -m pip install --upgrade pip

if (Test-Path "requirements.txt") {
    & $python -m pip install -r requirements.txt
}
else {
    throw "No se encontro requirements.txt."
}

# Instalar dependencias frontend
Write-Host "[4/4] Instalando dependencias frontend..."

if (Test-Path "frontend\package.json") {
    Push-Location frontend

    try {
        npm install
        if ($LASTEXITCODE -ne 0) {
            throw "Error instalando dependencias del frontend."
        }
    }
    finally {
        Pop-Location
    }
}
else {
    throw "No se encontro frontend\package.json."
}

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host " INSTALACION COMPLETADA CORRECTAMENTE yeeees "
Write-Host "======================================" -ForegroundColor Green
Write-Host ""
Write-Host "Backend:  .\.venv\Scripts\python.exe -m uvicorn main:app --reload"
Write-Host "Frontend: cd frontend; npm run dev"
