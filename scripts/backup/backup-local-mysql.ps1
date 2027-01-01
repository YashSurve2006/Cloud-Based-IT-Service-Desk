# ==============================================================================
# CloudDesk ITSM — Local MySQL 8.0 Safe Backup Script (Windows PowerShell)
# Uses mysqldump --result-file to guarantee clean UTF-8 output (NO BOM).
# Reads DB_* from backend/.env without ever printing passwords.
# Never modifies, drops, or truncates the source database.
# ==============================================================================
param(
  [string]$EnvFile = "backend\.env",
  [string]$OutputDir = "backups"
)

$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$envPath = Join-Path $repoRoot $EnvFile
$backupDir = Join-Path $repoRoot $OutputDir

if (-not (Test-Path $envPath)) {
  throw "Environment file not found: $envPath"
}

$cfg = @{}
foreach ($line in Get-Content $envPath) {
  if ($line -match '^\s*([A-Za-z0-9_]+)=(.*)$') {
    $cfg[$matches[1]] = $matches[2].Trim()
  }
}

$dbHost = if ($cfg["DB_HOST"]) { $cfg["DB_HOST"] } else { "127.0.0.1" }
$dbPort = if ($cfg["DB_PORT"]) { $cfg["DB_PORT"] } else { "3306" }
$dbName = $cfg["DB_NAME"]
$dbUser = $cfg["DB_USER"]
$dbPass = if ($null -ne $cfg["DB_PASSWORD"]) { $cfg["DB_PASSWORD"] } else { "" }

if (-not $dbName -or -not $dbUser) {
  throw "DB_NAME and DB_USER must be set in $envPath"
}

if (-not (Get-Command mysqldump -ErrorAction SilentlyContinue)) {
  throw "mysqldump not found on PATH"
}

New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$dumpFile = Join-Path $backupDir "${dbName}_${timestamp}.sql"
$checksumFile = "${dumpFile}.sha256"

# Escape backslash and double quote for MySQL option file syntax
$escapedPass = $dbPass.Replace('\', '\\').Replace('"', '\"')

# Pass credentials via temporary defaults-extra-file so password never appears in argv/logs
$defaultsFile = [System.IO.Path]::GetTempFileName()
try {
  $cnfContent = "[client]`nuser=$dbUser`npassword=`"$escapedPass`"`nhost=$dbHost`nport=$dbPort`n"
  [System.IO.File]::WriteAllText($defaultsFile, $cnfContent, (New-Object System.Text.UTF8Encoding $false))

  & mysqldump `
    "--defaults-extra-file=$defaultsFile" `
    --single-transaction `
    --routines `
    --triggers `
    --events `
    --hex-blob `
    --default-character-set=utf8mb4 `
    --set-gtid-purged=OFF `
    --no-tablespaces `
    "--result-file=$dumpFile" `
    $dbName

  if ($LASTEXITCODE -ne 0) {
    Remove-Item -Force -ErrorAction SilentlyContinue $dumpFile
    throw "mysqldump failed with exit code $LASTEXITCODE"
  }
} finally {
  Remove-Item -Force -ErrorAction SilentlyContinue $defaultsFile
}

$hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
[System.IO.File]::WriteAllText($checksumFile, "$hash  $(Split-Path $dumpFile -Leaf)`n", (New-Object System.Text.UTF8Encoding $false))

$sizeBytes = (Get-Item $dumpFile).Length
Write-Output "BACKUP_OK file=$dumpFile size_bytes=$sizeBytes sha256=$hash"
