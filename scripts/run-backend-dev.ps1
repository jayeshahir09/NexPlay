# Loads backend\.env.local into the current process and starts Spring Boot (dev profile).
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $repoRoot "backend\.env.local"

if (-not (Test-Path $envFile)) {
    Write-Error "Missing $envFile. Create it from .env.example first."
    exit 1
}

Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#")) { return }
    $idx = $line.IndexOf("=")
    if ($idx -lt 1) { return }
    $key = $line.Substring(0, $idx).Trim()
    $value = $line.Substring($idx + 1).Trim()
    if ($value -like "REPLACE_WITH_*") {
        Write-Warning "Variable '$key' still has a placeholder value in backend\.env.local — please replace it."
    }
    [System.Environment]::SetEnvironmentVariable($key, $value, "Process")
}

Write-Host "Loaded backend\.env.local -> starting Spring Boot (profile: $($env:SPRING_PROFILES_ACTIVE))..." -ForegroundColor Green
Push-Location (Join-Path $repoRoot "backend")
try {
    mvn spring-boot:run "-Dspring-boot.run.profiles=$($env:SPRING_PROFILES_ACTIVE)"
} finally {
    Pop-Location
}
