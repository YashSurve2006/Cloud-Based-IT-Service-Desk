# ==============================================================================
# CloudDesk ITSM — Local Production Release Packager (Windows PowerShell)
# Builds frontend dist/ and packages backend/ (excluding node_modules & .env).
# NEVER includes secrets, .env files, backups, or local uploads.
# ==============================================================================
param(
  [string]$OutDir = "dist-release"
)

$ErrorActionPreference = "Stop"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$outPath = Join-Path $repoRoot $OutDir
$stageDir = Join-Path $outPath "stage"

Write-Output "1/4 Building production frontend..."
Push-Location (Join-Path $repoRoot "frontend")
$env:VITE_API_BASE_URL = "/api/v1"
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend build failed" }
Pop-Location

Write-Output "2/4 Preparing clean staging directory..."
if (Test-Path $outPath) { Remove-Item -Recurse -Force $outPath }
New-Item -ItemType Directory -Force -Path "$stageDir\backend", "$stageDir\frontend", "$stageDir\deploy", "$stageDir\backup" | Out-Null

# Copy backend code ONLY (never .env, node_modules, storage, or tests)
foreach ($item in @("package.json", "package-lock.json", "src", "scripts", "migrations")) {
  Copy-Item -Recurse -Path (Join-Path $repoRoot "backend\$item") -Destination "$stageDir\backend\$item"
}
Copy-Item -Recurse -Path (Join-Path $repoRoot "frontend\dist") -Destination "$stageDir\frontend\dist"
Copy-Item -Path (Join-Path $repoRoot "scripts\deploy\deploy-app.sh") -Destination "$stageDir\deploy\deploy-app.sh"
Copy-Item -Path (Join-Path $repoRoot "scripts\deploy\ecosystem.config.cjs") -Destination "$stageDir\deploy\ecosystem.config.cjs"
Copy-Item -Path (Join-Path $repoRoot "scripts\deploy\nginx.conf.template") -Destination "$stageDir\deploy\nginx.conf.template"
Copy-Item -Path (Join-Path $repoRoot "scripts\backup\backup-mysql.sh") -Destination "$stageDir\backup\backup-mysql.sh"
Copy-Item -Path (Join-Path $repoRoot "scripts\backup\restore-mysql.sh") -Destination "$stageDir\backup\restore-mysql.sh"

# Safety check: ensure ZERO .env or .pem/.key files slipped into stage
$leaks = Get-ChildItem -Recurse -Force $stageDir | Where-Object { $_.Name -match '^\.env(\.|$)|\.pem$|\.key$' }
if ($leaks) {
  Remove-Item -Recurse -Force $outPath
  throw "ABORT: Sensitive file detected in release bundle: $($leaks.FullName -join ', ')"
}

Write-Output "3/4 Archiving release bundle..."
$archive = Join-Path $outPath "clouddesk-release.tar.gz"
tar -czf $archive -C $stageDir .
if ($LASTEXITCODE -ne 0) { throw "tar archive failed" }

Write-Output "4/4 Writing SHA-256 checksum..."
$hash = (Get-FileHash -Path $archive -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  clouddesk-release.tar.gz" | Set-Content -Path "${archive}.sha256" -Encoding ASCII
Remove-Item -Recurse -Force $stageDir

$sizeKb = [Math]::Round(((Get-Item $archive).Length / 1KB), 1)
Write-Output "RELEASE_OK archive=$archive size_kb=$sizeKb sha256=$hash"
