<#
.SYNOPSIS
    Instalador de Moon Root (ROOT ACCESS) para Windows 10 y 11.

.DESCRIPTION
    Verifica requisitos, crea el entorno virtual de Python, instala las
    dependencias del backend y del frontend, crea .env desde .env.example
    (solo si no existe) y ofrece descargar el modelo local de Ollama.
    No requiere privilegios de administrador y nunca solicita claves de API.

.PARAMETER PullModel
    Descarga el modelo de Ollama sin preguntar.

.PARAMETER SkipModel
    No ofrece la descarga del modelo de Ollama.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\install.ps1
#>
[CmdletBinding()]
param(
    [switch]$PullModel,
    [switch]$SkipModel
)

# "Continue": los programas externos (pip, npm, ollama) escriben avisos en
# stderr; los fallos se detectan por su código de salida.
$ErrorActionPreference = "Continue"
Set-StrictMode -Version 2.0

trap {
    Write-Host "  X   Error inesperado: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "La instalación se detuvo. Corrige el problema y vuelve a ejecutar install.ps1." -ForegroundColor Red
    exit 1
}

$Root = $PSScriptRoot
$OllamaModel = "qwen3.5:latest"
$OllamaModelSize = "6.6 GB"
$MinPython = [version]"3.12"
$Total = 7

function Write-Step([int]$n, [string]$text) {
    Write-Host ""
    Write-Host "[$n/$Total] $text" -ForegroundColor Cyan
}
function Write-Ok([string]$text)   { Write-Host "  OK  $text" -ForegroundColor Green }
function Write-Warn([string]$text) { Write-Host "  !   $text" -ForegroundColor Yellow }
function Write-Fail([string]$text) { Write-Host "  X   $text" -ForegroundColor Red }

function Stop-Install([string]$message, [string]$help) {
    Write-Fail $message
    if ($help) { Write-Host "      $help" -ForegroundColor Yellow }
    Write-Host ""
    Write-Host "La instalación se detuvo. Corrige el problema y vuelve a ejecutar install.ps1." -ForegroundColor Red
    exit 1
}

function Get-VersionFromText([string]$text) {
    if ($text -match "(\d+)\.(\d+)(\.(\d+))?") {
        $patch = 0
        if ($Matches[4]) { $patch = [int]$Matches[4] }
        return New-Object Version ([int]$Matches[1]), ([int]$Matches[2]), $patch
    }
    return $null
}

function Invoke-Native([string]$exe, [string[]]$arguments) {
    # Ejecuta un programa externo y devuelve su salida sin detener el script
    # por mensajes en stderr.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $exe @arguments 2>&1 | ForEach-Object { "$_" }
        return @{ Code = $LASTEXITCODE; Output = ($output -join "`n") }
    }
    catch {
        return @{ Code = 1; Output = "$_" }
    }
    finally {
        $ErrorActionPreference = $previous
    }
}

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "   ROOT ACCESS · MOON ROOT · INSTALADOR"
Write-Host "======================================" -ForegroundColor Green
Write-Host "Carpeta: $Root"

Push-Location $Root
try {
    # ------------------------------------------------------------------
    Write-Step 1 "Verificando Python (mínimo $MinPython)..."
    $pythonCmd = $null
    $pythonArgs = @()
    $candidates = @(
        @{ Exe = "py"; Args = @("-3") },
        @{ Exe = "python"; Args = @() },
        @{ Exe = "python3"; Args = @() }
    )
    foreach ($candidate in $candidates) {
        if (-not (Get-Command $candidate.Exe -ErrorAction SilentlyContinue)) { continue }
        $result = Invoke-Native $candidate.Exe ($candidate.Args + @("--version"))
        # El alias de Microsoft Store no devuelve versión: se ignora.
        $version = Get-VersionFromText $result.Output
        if ($result.Code -eq 0 -and $version) {
            if ($version -ge $MinPython) {
                $pythonCmd = $candidate.Exe
                $pythonArgs = $candidate.Args
                Write-Ok "Python $version ($($candidate.Exe))"
                break
            }
            Write-Warn "Python $version encontrado con '$($candidate.Exe)', pero se requiere $MinPython o superior."
        }
    }
    if (-not $pythonCmd) {
        Stop-Install "No se encontró Python $MinPython o superior." `
            "Instálalo desde https://www.python.org/downloads/windows/ y marca 'Add python.exe to PATH'."
    }

    # ------------------------------------------------------------------
    Write-Step 2 "Verificando Node.js y npm (Node ^20.19 o 22.12+)..."
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Stop-Install "No se encontró Node.js." "Instala la versión LTS desde https://nodejs.org/"
    }
    $nodeVersion = Get-VersionFromText (Invoke-Native "node" @("--version")).Output
    $nodeOk = $nodeVersion -and (
        ($nodeVersion.Major -eq 20 -and $nodeVersion -ge [version]"20.19.0") -or
        ($nodeVersion.Major -eq 22 -and $nodeVersion -ge [version]"22.12.0") -or
        ($nodeVersion.Major -gt 22)
    )
    if (-not $nodeOk) {
        Stop-Install "Node.js $nodeVersion no es compatible con Vite 8 (requiere ^20.19.0 o >=22.12.0)." `
            "Actualiza a la versión LTS desde https://nodejs.org/"
    }
    Write-Ok "Node.js $nodeVersion"
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        Stop-Install "No se encontró npm." "npm se instala junto con Node.js: https://nodejs.org/"
    }
    Write-Ok "npm $((Invoke-Native 'npm' @('--version')).Output.Trim())"

    # ------------------------------------------------------------------
    Write-Step 3 "Verificando Ollama (proveedor de IA local)..."
    $ollamaFound = [bool](Get-Command ollama -ErrorAction SilentlyContinue)
    if ($ollamaFound) {
        Write-Ok ((Invoke-Native "ollama" @("--version")).Output.Trim() -split "`n" | Select-Object -Last 1)
    }
    else {
        Write-Warn "Ollama no está instalado. Moon Root lo usa como proveedor predeterminado."
        Write-Warn "Descárgalo desde https://ollama.com/download y vuelve a ejecutar install.ps1 para obtener el modelo."
    }

    # ------------------------------------------------------------------
    Write-Step 4 "Preparando entorno virtual (.venv)..."
    $venvPython = Join-Path $Root ".venv\Scripts\python.exe"
    if (Test-Path $venvPython) {
        Write-Ok "El entorno .venv ya existe; se reutiliza."
    }
    else {
        $result = Invoke-Native $pythonCmd ($pythonArgs + @("-m", "venv", ".venv"))
        if ($result.Code -ne 0 -or -not (Test-Path $venvPython)) {
            Stop-Install "No se pudo crear .venv." $result.Output
        }
        Write-Ok "Entorno .venv creado."
    }

    # ------------------------------------------------------------------
    Write-Step 5 "Instalando dependencias de Python (requirements.txt)..."
    if (-not (Test-Path "requirements.txt")) { Stop-Install "No se encontró requirements.txt." }
    & $venvPython -m pip install --disable-pip-version-check --upgrade pip --quiet
    & $venvPython -m pip install --disable-pip-version-check -r requirements.txt
    if ($LASTEXITCODE -ne 0) {
        Stop-Install "Falló la instalación de dependencias de Python." `
            "Revisa tu conexión a internet y los mensajes de pip mostrados arriba."
    }
    Write-Ok "Dependencias de Python instaladas."

    # ------------------------------------------------------------------
    Write-Step 6 "Instalando dependencias del frontend..."
    if (-not (Test-Path "frontend\package.json")) { Stop-Install "No se encontró frontend\package.json." }
    Push-Location frontend
    try {
        if (Test-Path "package-lock.json") {
            Write-Host "  Usando npm ci (versiones exactas de package-lock.json)..."
            & npm ci --no-audit --no-fund
        }
        else {
            & npm install --no-audit --no-fund
        }
        if ($LASTEXITCODE -ne 0) {
            Stop-Install "Falló la instalación de dependencias del frontend." `
                "Si node_modules está en uso, cierra Moon Root (.\stop.ps1) y vuelve a intentarlo."
        }
    }
    finally {
        Pop-Location
    }
    Write-Ok "Dependencias del frontend instaladas."

    # ------------------------------------------------------------------
    Write-Step 7 "Configurando .env y proveedor de IA..."
    if (Test-Path ".env") {
        Write-Ok ".env ya existe; no se sobrescribe."
        $envText = Get-Content ".env" -Raw -Encoding UTF8 -ErrorAction Stop
        $additions = @()
        if ($envText -notmatch "(?m)^\s*AI_PROVIDER\s*=") { $additions += "AI_PROVIDER=ollama" }
        if ($envText -notmatch "(?m)^\s*OLLAMA_MODEL\s*=") { $additions += "OLLAMA_MODEL=$OllamaModel" }
        if ($envText -notmatch "(?m)^\s*OLLAMA_BASE_URL\s*=") { $additions += "OLLAMA_BASE_URL=http://127.0.0.1:11434" }
        if ($additions.Count -gt 0) {
            $block = "`r`n# Agregado por install.ps1`r`n" + ($additions -join "`r`n") + "`r`n"
            [System.IO.File]::AppendAllText((Join-Path $Root ".env"), $block, (New-Object System.Text.UTF8Encoding $false))
            Write-Ok "Se agregaron variables faltantes: $(($additions | ForEach-Object { ($_ -split '=')[0] }) -join ', ')"
        }
        elseif ($envText -match "(?m)^\s*AI_PROVIDER\s*=\s*(\S+)") {
            Write-Ok "Proveedor configurado en .env: $($Matches[1])"
        }
    }
    else {
        if (-not (Test-Path ".env.example")) { Stop-Install "No se encontró .env.example." }
        Copy-Item ".env.example" ".env" -ErrorAction Stop
        Write-Ok ".env creado desde .env.example con Ollama como proveedor predeterminado."
        Write-Ok "No se requieren claves de API para Ollama."
    }

    # ------------------------------------------------------------------
    if ($ollamaFound -and -not $SkipModel) {
        $list = Invoke-Native "ollama" @("list")
        if ($list.Code -ne 0) {
            Write-Warn "Ollama está instalado pero no responde. Abre la aplicación Ollama y ejecuta: ollama pull $OllamaModel"
        }
        elseif ($list.Output -match [regex]::Escape($OllamaModel)) {
            Write-Ok "El modelo $OllamaModel ya está descargado."
        }
        else {
            $answer = "n"
            if ($PullModel) {
                $answer = "s"
            }
            else {
                Write-Host ""
                Write-Host "  El modelo $OllamaModel ocupa aproximadamente $OllamaModelSize." -ForegroundColor Yellow
                try { $answer = Read-Host "  ¿Descargarlo ahora? (s/N)" } catch { $answer = "n" }
            }
            if ($answer -match "^(s|si|sí|y|yes)$") {
                & ollama pull $OllamaModel
                if ($LASTEXITCODE -eq 0) { Write-Ok "Modelo $OllamaModel descargado." }
                else { Write-Warn "No se pudo descargar el modelo. Inténtalo luego con: ollama pull $OllamaModel" }
            }
            else {
                Write-Warn "Modelo no descargado. Puedes hacerlo luego con: ollama pull $OllamaModel"
            }
        }
    }
}
finally {
    Pop-Location
}

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "   INSTALACIÓN COMPLETADA"
Write-Host "======================================" -ForegroundColor Green
Write-Host "Iniciar:  powershell -ExecutionPolicy Bypass -File .\start.ps1"
Write-Host "Detener:  powershell -ExecutionPolicy Bypass -File .\stop.ps1"
Write-Host ""
exit 0
