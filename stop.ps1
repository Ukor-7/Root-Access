<#
.SYNOPSIS
    Detiene Moon Root.

.DESCRIPTION
    Detiene únicamente los procesos registrados por start.ps1 en
    .moonroot\state.json. Antes de detener cada uno comprueba que el PID,
    la fecha de creación y el comando coincidan con lo registrado, para no
    tocar otros procesos de Python, Node.js u Ollama.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\stop.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Continue"
Set-StrictMode -Version 2.0

$StateFile = Join-Path $PSScriptRoot ".moonroot\state.json"

Write-Host ""
Write-Host "ROOT ACCESS · MOON ROOT · DETENER" -ForegroundColor Green

if (-not (Test-Path $StateFile)) {
    Write-Host "  No hay procesos registrados por start.ps1. Nada que detener." -ForegroundColor Yellow
    exit 0
}

try {
    # En PowerShell 5.1, ConvertFrom-Json devuelve el arreglo como un único objeto.
    $entries = @()
    foreach ($item in (Get-Content $StateFile -Raw -ErrorAction Stop | ConvertFrom-Json)) { $entries += $item }
}
catch {
    Write-Host "  X   No se pudo leer .moonroot\state.json; no se detiene ningún proceso." -ForegroundColor Red
    exit 1
}

foreach ($entry in $entries) {
    $info = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$entry.pid)" -ErrorAction SilentlyContinue
    if (-not $info) {
        Write-Host "  -   $($entry.name) (PID $($entry.pid)) ya no estaba en ejecución." -ForegroundColor DarkGray
        continue
    }
    $sameProcess = ($info.CreationDate.ToString("yyyyMMddHHmmssfffffff") -eq $entry.created) -and
        ($info.CommandLine -like "*$($entry.marker)*")
    if (-not $sameProcess) {
        Write-Host "  !   El PID $($entry.pid) pertenece ahora a otro proceso; no se toca." -ForegroundColor Yellow
        continue
    }
    # /T detiene también los subprocesos creados por este proceso (p. ej. esbuild).
    & taskkill.exe /PID $entry.pid /T /F 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  OK  $($entry.name) detenido (PID $($entry.pid))." -ForegroundColor Green
    }
    else {
        Write-Host "  X   No se pudo detener $($entry.name) (PID $($entry.pid))." -ForegroundColor Red
    }
}

Remove-Item $StateFile -Force -ErrorAction SilentlyContinue
Write-Host "  Moon Root detenido." -ForegroundColor Green
exit 0
