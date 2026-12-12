<#
.SYNOPSIS
    Inicia Moon Root: backend en 127.0.0.1:8001 y frontend en localhost:5173.

.DESCRIPTION
    Verifica la instalación, comprueba Ollama cuando es el proveedor
    seleccionado, detecta conflictos de puertos sin detener procesos ajenos,
    inicia ambos servicios en segundo plano, espera a que respondan y abre
    el navegador. Los procesos iniciados se registran en .moonroot\state.json
    para que stop.ps1 detenga únicamente esos procesos.

.PARAMETER Codex
    Usa el proveedor experimental Codex CLI (solo demostración local, con la
    sesión de Codex del propio equipo). Debe indicarse de forma explícita.

.PARAMETER NoBrowser
    No abre el navegador al terminar.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start.ps1 -Codex
#>
[CmdletBinding()]
param(
    [switch]$Codex,
    [switch]$NoBrowser,
    # Solo para pruebas: el frontend espera el backend en 8001 y CORS permite localhost:5173.
    [int]$BackendPort = 8001,
    [int]$FrontendPort = 5173,
    [int]$TimeoutSeconds = 90
)

$ErrorActionPreference = "Continue"
Set-StrictMode -Version 2.0

# Cualquier error inesperado detiene el script y limpia lo que haya iniciado.
$script:Launched = @()
$script:WroteState = $false
trap {
    Write-Host "  X   Error inesperado: $($_.Exception.Message)" -ForegroundColor Red
    foreach ($item in $script:Launched) {
        $info = Get-CimInstance Win32_Process -Filter "ProcessId=$($item.pid)" -ErrorAction SilentlyContinue
        if ($info -and $info.CreationDate.ToString("yyyyMMddHHmmssfffffff") -eq $item.created) {
            & taskkill.exe /PID $item.pid /T /F 2>&1 | Out-Null
        }
    }
    # Solo se borra el registro si lo escribió esta misma ejecución.
    if ($script:WroteState -and (Test-Path $StateFile)) { Remove-Item $StateFile -Force -ErrorAction SilentlyContinue }
    exit 1
}

$Root = $PSScriptRoot
$StateDir = Join-Path $Root ".moonroot"
$LogDir = Join-Path $StateDir "logs"
$StateFile = Join-Path $StateDir "state.json"
$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
$ViteScript = Join-Path $Root "frontend\node_modules\vite\bin\vite.js"
$BackendUrl = "http://127.0.0.1:$BackendPort"
$FrontendUrl = "http://localhost:$FrontendPort"

function Write-Ok([string]$text)   { Write-Host "  OK  $text" -ForegroundColor Green }
function Write-Warn([string]$text) { Write-Host "  !   $text" -ForegroundColor Yellow }
function Write-Fail([string]$text) { Write-Host "  X   $text" -ForegroundColor Red }

function Read-DotEnv([string]$path) {
    $values = @{}
    if (Test-Path $path) {
        foreach ($line in Get-Content $path -Encoding UTF8) {
            if ($line -match "^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$") {
                $values[$Matches[1]] = $Matches[2].Trim('"').Trim("'")
            }
        }
    }
    return $values
}

function Read-State([string]$path) {
    # En PowerShell 5.1, ConvertFrom-Json devuelve el arreglo como un único
    # objeto; se enumera explícitamente para obtener cada proceso.
    $items = @()
    foreach ($item in (Get-Content $path -Raw -ErrorAction Stop | ConvertFrom-Json)) { $items += $item }
    return ,$items
}

function Get-ProcessInfo([int]$processId) {
    return Get-CimInstance Win32_Process -Filter "ProcessId=$processId" -ErrorAction SilentlyContinue
}

function Test-OwnProcess($entry) {
    # Un proceso es "nuestro" solo si coincide el PID, la fecha de creación
    # y el comando registrado (evita confundir PIDs reutilizados).
    if (-not $entry) { return $false }
    $info = Get-ProcessInfo ([int]$entry.pid)
    if (-not $info) { return $false }
    if ($info.CreationDate.ToString("yyyyMMddHHmmssfffffff") -ne $entry.created) { return $false }
    return ($info.CommandLine -like "*$($entry.marker)*")
}

function Get-PortOwner([int]$port) {
    $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $conn) { return $null }
    $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
    $name = "desconocido"
    if ($proc) { $name = $proc.ProcessName }
    return @{ Pid = $conn.OwningProcess; Name = $name }
}

function Test-Url([string]$url) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500)
    }
    catch {
        return $false
    }
}

function Stop-Started($entries) {
    foreach ($entry in $entries) {
        if (Test-OwnProcess $entry) {
            & taskkill.exe /PID $entry.pid /T /F 2>&1 | Out-Null
        }
    }
}

function Show-LogTail([string]$name) {
    foreach ($suffix in @("out", "err")) {
        $file = Join-Path $LogDir "$name.$suffix.log"
        if ((Test-Path $file) -and (Get-Item $file).Length -gt 0) {
            Write-Host "  --- últimas líneas de .moonroot\logs\$name.$suffix.log ---" -ForegroundColor DarkGray
            Get-Content $file -Tail 15 | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
        }
    }
}

function Start-MoonService([string]$name, [string]$exe, [string]$arguments, [string]$workdir, [string]$marker) {
    # Se lanza mediante cmd.exe sin heredar identificadores de esta consola
    # (Start-Process sin -Redirect* usa ShellExecute); cmd.exe escribe los
    # registros. Así start.ps1 termina aunque su salida esté canalizada.
    $outLog = Join-Path $LogDir "$name.out.log"
    $errLog = Join-Path $LogDir "$name.err.log"
    $cmdArgs = "/d /s /c `"`"$exe`" $arguments > `"$outLog`" 2> `"$errLog`"`""
    $process = Start-Process -FilePath $env:ComSpec -ArgumentList $cmdArgs -WorkingDirectory $workdir `
        -WindowStyle Hidden -PassThru
    Start-Sleep -Milliseconds 1500
    $info = Get-ProcessInfo $process.Id
    if (-not $info) {
        Write-Fail "El $name terminó inmediatamente."
        $errLog = Join-Path $LogDir "$name.err.log"
        if ((Test-Path $errLog) -and (Select-String -Path $errLog -Pattern "another Vite dev process" -Quiet)) {
            Write-Host "      Ya hay un servidor de Vite de este proyecto en ejecución (por ejemplo, 'npm run dev' abierto a mano)." -ForegroundColor Yellow
            Write-Host "      start.ps1 no lo detiene: ciérralo en su terminal y vuelve a intentarlo." -ForegroundColor Yellow
        }
        else {
            Show-LogTail $name
        }
        return $null
    }
    $entry = [pscustomobject]@{
        name    = $name
        pid     = $process.Id
        created = $info.CreationDate.ToString("yyyyMMddHHmmssfffffff")
        marker  = $marker
        url     = ""
    }
    $script:Launched += $entry
    return $entry
}

Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "   ROOT ACCESS · MOON ROOT · INICIO"
Write-Host "======================================" -ForegroundColor Green

# --- 1. Instalación -----------------------------------------------------
if (-not (Test-Path $VenvPython)) {
    Write-Fail "No se encontró .venv. Ejecuta primero: powershell -ExecutionPolicy Bypass -File .\install.ps1"
    exit 1
}
if (-not (Test-Path $ViteScript)) {
    Write-Fail "Faltan las dependencias del frontend. Ejecuta primero install.ps1."
    exit 1
}
if (-not (Test-Path (Join-Path $Root ".env"))) {
    Write-Fail "No se encontró .env. Ejecuta primero install.ps1 (lo crea desde .env.example)."
    exit 1
}
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Fail "No se encontró Node.js en PATH. Instálalo desde https://nodejs.org/"
    exit 1
}
Write-Ok "Instalación encontrada."

# --- 2. ¿Ya está en ejecución? ------------------------------------------
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
if (Test-Path $StateFile) {
    $previous = Read-State $StateFile
    $alive = @($previous | Where-Object { Test-OwnProcess $_ })
    if ($alive.Count -eq $previous.Count -and $alive.Count -gt 0) {
        Write-Ok "Moon Root ya está en ejecución ($FrontendUrl)."
        if (-not $NoBrowser) { Start-Process $FrontendUrl }
        exit 0
    }
    if ($alive.Count -gt 0) {
        Write-Warn "Ejecución anterior incompleta; se detienen sus procesos restantes."
        Stop-Started $alive
    }
    Remove-Item $StateFile -Force
}

# --- 3. Proveedor de IA -------------------------------------------------
$dotenv = Read-DotEnv (Join-Path $Root ".env")
$provider = "ollama"
if ($dotenv.ContainsKey("AI_PROVIDER") -and $dotenv["AI_PROVIDER"]) { $provider = $dotenv["AI_PROVIDER"].ToLower() }

if ($Codex) {
    $provider = "codex"
    Write-Warn "Proveedor EXPERIMENTAL Codex: usa la sesión local de Codex de este equipo."
    Write-Warn "Solo para demostración local; el backend rechaza clientes que no sean localhost."
}
elseif ($provider -eq "codex") {
    Write-Fail "AI_PROVIDER=codex en .env. Codex solo se habilita de forma explícita: usa .\start.ps1 -Codex"
    Write-Host "      o cambia AI_PROVIDER=ollama en .env." -ForegroundColor Yellow
    exit 1
}
Write-Ok "Proveedor de IA: $provider"

if ($provider -eq "ollama") {
    $ollamaUrl = "http://127.0.0.1:11434"
    if ($dotenv.ContainsKey("OLLAMA_BASE_URL") -and $dotenv["OLLAMA_BASE_URL"]) { $ollamaUrl = $dotenv["OLLAMA_BASE_URL"].TrimEnd("/") }
    $model = $null
    if ($dotenv.ContainsKey("OLLAMA_MODEL")) { $model = $dotenv["OLLAMA_MODEL"] }
    if (-not $model) {
        Write-Fail "OLLAMA_MODEL está vacío en .env (por ejemplo: OLLAMA_MODEL=qwen3.5:latest)."
        exit 1
    }
    try {
        $tags = Invoke-RestMethod -Uri "$ollamaUrl/api/tags" -TimeoutSec 5
    }
    catch {
        Write-Fail "Ollama no responde en $ollamaUrl."
        Write-Host "      Abre la aplicación Ollama (o ejecuta 'ollama serve') y vuelve a intentarlo." -ForegroundColor Yellow
        Write-Host "      Si no lo tienes: https://ollama.com/download" -ForegroundColor Yellow
        exit 1
    }
    $names = @($tags.models | ForEach-Object { $_.name })
    $wanted = $model
    if ($wanted -notmatch ":") { $wanted = "${wanted}:latest" }
    if ($names -notcontains $wanted -and $names -notcontains $model) {
        Write-Fail "El modelo $model no está descargado en Ollama."
        Write-Host "      Descárgalo con: ollama pull $model" -ForegroundColor Yellow
        exit 1
    }
    Write-Ok "Ollama disponible con el modelo $model."
}

# --- 4. Puertos ---------------------------------------------------------
$conflict = $false
foreach ($port in @($BackendPort, $FrontendPort)) {
    $owner = Get-PortOwner $port
    if ($owner) {
        Write-Fail "El puerto $port ya está en uso por '$($owner.Name)' (PID $($owner.Pid))."
        $conflict = $true
    }
}
if ($conflict) {
    Write-Host "      start.ps1 no detiene procesos ajenos. Cierra ese programa y vuelve a intentarlo." -ForegroundColor Yellow
    Write-Host "      Si es una ejecución anterior de Moon Root iniciada a mano, ciérrala en su terminal." -ForegroundColor Yellow
    exit 1
}
Write-Ok "Puertos $BackendPort y $FrontendPort libres."

# --- 5. Backend ---------------------------------------------------------
$saved = @{}
foreach ($name in @("AI_PROVIDER", "CODEX_DEMO_ENABLED", "PYTHONUTF8", "PYTHONIOENCODING")) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
}
try {
    # Variables solo para el proceso hijo; tienen prioridad sobre .env.
    $env:AI_PROVIDER = $provider
    if ($Codex) { $env:CODEX_DEMO_ENABLED = "true" } else { $env:CODEX_DEMO_ENABLED = "false" }
    $env:PYTHONUTF8 = "1"
    $env:PYTHONIOENCODING = "utf-8"

    Write-Host ""
    Write-Host "Iniciando backend en $BackendUrl ..." -ForegroundColor Cyan
    $backend = Start-MoonService "backend" $VenvPython `
        "-m uvicorn main:app --host 127.0.0.1 --port $BackendPort" $Root "uvicorn main:app"
}
finally {
    foreach ($name in $saved.Keys) {
        [Environment]::SetEnvironmentVariable($name, $saved[$name], "Process")
    }
}
if (-not $backend) { exit 1 }
$backend.url = $BackendUrl

# --- 6. Frontend --------------------------------------------------------
Write-Host "Iniciando frontend en $FrontendUrl ..." -ForegroundColor Cyan
$frontend = Start-MoonService "frontend" $node.Source `
    "node_modules/vite/bin/vite.js --host localhost --port $FrontendPort --strictPort" `
    (Join-Path $Root "frontend") "vite/bin/vite.js"
if (-not $frontend) {
    Stop-Started @($backend)
    exit 1
}
$frontend.url = $FrontendUrl

$started = @($backend, $frontend)
ConvertTo-Json -InputObject $started -Depth 3 | Set-Content -Path $StateFile -Encoding UTF8
$script:WroteState = $true

# --- 7. Comprobación ----------------------------------------------------
Write-Host "Esperando a que ambos servicios respondan (máx. $TimeoutSeconds s)..." -ForegroundColor Cyan
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
$backendUp = $false
$frontendUp = $false
while ((Get-Date) -lt $deadline -and -not ($backendUp -and $frontendUp)) {
    if (-not $backendUp) { $backendUp = Test-Url "$BackendUrl/health" }
    if (-not $frontendUp) { $frontendUp = Test-Url $FrontendUrl }
    foreach ($entry in $started) {
        if (-not (Test-OwnProcess $entry)) {
            Write-Fail "El $($entry.name) se detuvo durante el arranque."
            Show-LogTail $entry.name
            Stop-Started $started
            Remove-Item $StateFile -Force -ErrorAction SilentlyContinue
            exit 1
        }
    }
    if (-not ($backendUp -and $frontendUp)) { Start-Sleep -Seconds 1 }
}

if (-not ($backendUp -and $frontendUp)) {
    if (-not $backendUp) { Write-Fail "El backend no respondió en $BackendUrl/health."; Show-LogTail "backend" }
    if (-not $frontendUp) { Write-Fail "El frontend no respondió en $FrontendUrl."; Show-LogTail "frontend" }
    Stop-Started $started
    Remove-Item $StateFile -Force -ErrorAction SilentlyContinue
    exit 1
}

Write-Ok "Backend respondiendo:  $BackendUrl (PID $($backend.pid))"
Write-Ok "Frontend respondiendo: $FrontendUrl (PID $($frontend.pid))"
Write-Host ""
Write-Host "Moon Root está listo. Registros en .moonroot\logs\" -ForegroundColor Green
Write-Host "Para detenerlo: powershell -ExecutionPolicy Bypass -File .\stop.ps1"
if (-not $NoBrowser) { Start-Process $FrontendUrl }
exit 0
