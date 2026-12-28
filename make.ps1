param (
    [Parameter(Position = 0)]
    [string]$Target = "help",
    [Parameter(Position = 1)]
    [string]$EnvFile = "test.env",
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$ExtraArgs
)

# Normalize if user typed .\target or ./target
if ($Target.StartsWith(".\") -or $Target.StartsWith("./")) {
    $Target = $Target.Substring(2)
}

# Normalize if user specified an env file as target (e.g. .\make.ps1 test.env or .\make.ps1 dev.env)
if ($Target.EndsWith(".env") -or (Test-Path $Target -PathType Leaf)) {
    $EnvFile = $Target
    $Target = "test"
}

function Show-Help {
    Write-Host "Available targets:"
    Write-Host "  ./make.ps1 install          - Install dependencies"
    Write-Host "  ./make.ps1 dev              - Run development server (http://localhost:3000)"
    Write-Host "  ./make.ps1 preview          - Preview production build (http://localhost:3000)"
    Write-Host "  ./make.ps1 stop             - Stop any running dev servers"
    Write-Host "  ./make.ps1 build            - Build the project for production"
    Write-Host "  ./make.ps1 build-production - Build with optimizations (alias for build)"
    Write-Host "  ./make.ps1 clean            - Remove build artifacts and dependencies"
    Write-Host "  ./make.ps1 clean-build      - Remove only build artifacts"
    Write-Host "  ./make.ps1 docker-build     - Build Docker image (easy-lims:latest)"
    Write-Host "  ./make.ps1 docker-run       - Build & run Docker container"
    Write-Host "  ./make.ps1 android          - Run Android build/run process"
    Write-Host "  ./make.ps1 test             - Run E2E tests with Python Playwright (headed)"
    Write-Host "  ./make.ps1 test-e2e         - Run E2E tests with Python Playwright (headless)"
    Write-Host "  ./make.ps1 test-ui          - Run Python Playwright tests with UI/tracing"
    Write-Host "  ./make.ps1 format           - Format source files with Prettier"
    Write-Host "  ./make.ps1 format-check     - Check formatting without writing"
    Write-Host "  ./make.ps1 setup-hooks      - Install Git hooks"
    Write-Host "  ./make.ps1 db-setup         - Apply setup.sql to PostgreSQL database"
    Write-Host "  ./make.ps1 db-dump          - Export PostgreSQL database schema/dump"
}

function Invoke-Install {
    Write-Host "Installing root dependencies..." -ForegroundColor Green
    npm install
    if (Test-Path ui) {
        Write-Host "Installing UI dependencies..." -ForegroundColor Green
        Push-Location ui
        try {
            npm install
        } finally {
            Pop-Location
        }
    }
}

function Invoke-Build {
    Invoke-Install
    Write-Host "Building UI frontend..." -ForegroundColor Green
    if (Test-Path ui) {
        Push-Location ui
        try {
            npm run build
        } finally {
            Pop-Location
        }
    } else {
        npm run build
    }
    Write-Host "Copying dist to server/dist..." -ForegroundColor Green
    if (-not (Test-Path server/dist)) { New-Item -ItemType Directory -Path server/dist -Force }
    if (Test-Path ui/dist) { Copy-Item -Recurse -Force ui/dist/* server/dist/ }
}

function Invoke-CleanBuild {
    Write-Host "Cleaning build artifacts..." -ForegroundColor Green
    if (Test-Path ui/dist) { Remove-Item -Recurse -Force ui/dist }
    if (Test-Path server/dist) { Remove-Item -Recurse -Force server/dist }
    if (Test-Path dist) { Remove-Item -Recurse -Force dist }
}

function Invoke-Clean {
    Invoke-CleanBuild
    Write-Host "Cleaning dependencies..." -ForegroundColor Green
    if (Test-Path ui/node_modules) { Remove-Item -Recurse -Force ui/node_modules }
    if (Test-Path ui/package-lock.json) { Remove-Item -Force ui/package-lock.json }
    if (Test-Path node_modules) { Remove-Item -Recurse -Force node_modules }
}

function Get-SystemPython {
    foreach ($candidate in @("python3.12", "python3.13", "python3.14", "python3.11", "python3.10", "python", "python3")) {
        if (Get-Command $candidate -ErrorAction SilentlyContinue) {
            try {
                & $candidate -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
                if ($LASTEXITCODE -eq 0) { return $candidate }
            } catch {}
        }
    }
    foreach ($ver in @("Python312", "Python313", "Python314", "Python311", "Python310")) {
        $known = "$env:LOCALAPPDATA\Programs\Python\$ver\python.exe"
        if (Test-Path $known) { return $known }
    }
    if (Get-Command py -ErrorAction SilentlyContinue) {
        try {
            & py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
            if ($LASTEXITCODE -eq 0) { return "py" }
        } catch {}
    }
    return $null
}

function Assert-SystemPython {
    $sysPy = Get-SystemPython
    if (-not $sysPy) {
        $foundVer = ""
        if (Get-Command python -ErrorAction SilentlyContinue) {
            $foundVer = " (found: $(& python --version 2>&1))"
        }
        Write-Host ""
        Write-Host "[ERROR] Python 3.10+ was not found$foundVer." -ForegroundColor Red
        Write-Host "        Easy-LIMS requires Python 3.10+ (Python 3.12 recommended, needed for PDF report generation)." -ForegroundColor Red
        Write-Host "        Please install Python 3.12 and re-run:" -ForegroundColor Yellow
        Write-Host "          winget install Python.Python.3.12" -ForegroundColor Yellow
        Write-Host "          Or download from: https://www.python.org/downloads/" -ForegroundColor Yellow
        Write-Host ""
        exit 1
    }
    return $sysPy
}

function Ensure-Venv {
    $venvPy = "$PSScriptRoot\.venv\Scripts\python.exe"
    if (Test-Path $venvPy) {
        & $venvPy -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" 2>$null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Existing .venv uses Python < 3.10. Recreating .venv with Python 3.10+..." -ForegroundColor Yellow
            Remove-Item -Recurse -Force "$PSScriptRoot\.venv"
        }
    }
    if (-not (Test-Path $venvPy)) {
        $sysPy = Assert-SystemPython
        Write-Host "Virtual environment not found. Creating .venv using $sysPy..." -ForegroundColor Green
        if ($sysPy -eq "py") {
            & py -3 -m venv "$PSScriptRoot\.venv"
        } else {
            & $sysPy -m venv "$PSScriptRoot\.venv"
        }
        if (-not (Test-Path $venvPy)) {
            Write-Error "Failed to create .venv. Please install Python 3.10+ (Python 3.12 recommended) from https://www.python.org/downloads/."
            exit 1
        }
    }
    return $venvPy
}

function Invoke-Dev {
    Invoke-Build
    $py = Ensure-Venv
    Write-Host "Installing Python dependencies..." -ForegroundColor Green
    & $py -m pip install -r server/requirements.txt uvicorn
    Write-Host "Verifying PDF report generator engine..." -ForegroundColor Green
    & $py -c "import sys; sys.path.insert(0, 'server'); import report_generator"
    if ($LASTEXITCODE -ne 0) { exit 1 }
    Write-Host "Starting FastAPI server on http://0.0.0.0:8000..." -ForegroundColor Green
    & $py -m uvicorn main:app --app-dir "$PSScriptRoot\server" --reload-dir "$PSScriptRoot\server" --host 0.0.0.0 --reload --port 8000
}

function Invoke-Preview {
    Invoke-Build
    $py = Ensure-Venv
    Write-Host "Installing Python dependencies..." -ForegroundColor Green
    & $py -m pip install -r server/requirements.txt uvicorn
    Write-Host "Verifying PDF report generator engine..." -ForegroundColor Green
    & $py -c "import sys; sys.path.insert(0, 'server'); import report_generator"
    if ($LASTEXITCODE -ne 0) { exit 1 }
    Write-Host "Starting FastAPI server on http://0.0.0.0:8000..." -ForegroundColor Green
    & $py -m uvicorn main:app --app-dir "$PSScriptRoot\server" --host 0.0.0.0 --port 8000
}

function Invoke-Stop {
    Write-Host "Stopping servers on port 8000..." -ForegroundColor Green
    $connections = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue
    if ($connections) {
        foreach ($c in $connections) {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
        }
        Write-Host "Stopped processes running on port 8000." -ForegroundColor Green
    } else {
        Write-Host "No process found on port 8000." -ForegroundColor Yellow
    }
}

function Invoke-AndroidInstall {
    Write-Host "Installing mobile dependencies..." -ForegroundColor Green
    Push-Location mobile-apps/android
    try {
        npm install
    } finally {
        Pop-Location
    }
}

function Invoke-Android {
    Invoke-AndroidInstall
    Write-Host "Syncing app configuration..." -ForegroundColor Green
    Push-Location mobile-apps/android
    try {
        npx expo prebuild --platform android
        Write-Host "Starting Android build/run process..." -ForegroundColor Green
        npm run android
    } finally {
        Pop-Location
    }
}

function Get-PythonPath {
    return (Ensure-Venv)
}

function Invoke-InitTest {
    param ([string]$EnvFile = "test.env")
    if (-not (Test-Path $EnvFile)) {
        Write-Error "Error: '$EnvFile' file is missing. Please create '$EnvFile' using example file 'test.env.example'."
        exit 1
    }
    $py = Get-PythonPath
    Write-Host "Installing Python test dependencies..." -ForegroundColor Green
    & $py -m pip install -r tests/requirements.txt
    Write-Host "Installing Playwright chromium browser..." -ForegroundColor Green
    & $py -m playwright install chromium
}

function Invoke-Test {
    param ([string]$EnvFile = "test.env")
    Invoke-InitTest -EnvFile $EnvFile
    $py = Get-PythonPath
    Write-Host "Running Playwright tests (headed) via Python with $EnvFile..." -ForegroundColor Green
    & $py tests/run_tests.py --headed --env-file $EnvFile @ExtraArgs
}

function Invoke-TestE2E {
    param ([string]$EnvFile = "test.env")
    Invoke-InitTest -EnvFile $EnvFile
    $py = Get-PythonPath
    Write-Host "Running Playwright tests (E2E headless) via Python with $EnvFile..." -ForegroundColor Green
    & $py tests/run_tests.py --e2e --env-file $EnvFile @ExtraArgs
}

function Invoke-TestUI {
    param ([string]$EnvFile = "test.env")
    Invoke-InitTest -EnvFile $EnvFile
    $py = Get-PythonPath
    Write-Host "Running Playwright tests (UI mode) via Python with $EnvFile..." -ForegroundColor Green
    & $py tests/run_tests.py --ui --env-file $EnvFile @ExtraArgs
}

function Invoke-DbDump {
    if (-not $env:DB_PASSWORD) {
        Write-Error "DB_PASSWORD environment variable is not set. Set it via `$env:DB_PASSWORD='your-password'"
        return
    }
    if (-not $env:PROJECT_ID) {
        Write-Error "PROJECT_ID environment variable is not set. Set it via `$env:PROJECT_ID='your-project-id'"
        return
    }
    # $env:DB_PASSWORD='as'
    # $env:PROJECT_ID='as'
    # $env:PROJECT_ID_NEW='asds'
    $env:PATH='%PATH%;C:\Program Files\PostgreSQL\18\bin'

    pg_dump --schema-only --no-owner --no-privileges --quote-all-identifiers "postgresql://postgres:$($env:DB_PASSWORD)@db.$($env:PROJECT_ID).apiClient.co:5432/postgres" > data-model.sql
    pg_dump --format=custom --blobs --verbose "postgresql://postgres:$($env:DB_PASSWORD)@db.$($env:PROJECT_ID).apiClient.co:5432/postgres" -f full-database.dump
    # pg_dump "postgresql://postgres:$($env:DB_PASSWORD)@db.$($env:PROJECT_ID).apiClient.co:5432/postgres?sslmode=require" --no-owner --no-privileges --file="apiClient.sql"
pg_dump "postgresql://postgres:$($env:DB_PASSWORD)@db.$($env:PROJECT_ID).apiClient.co:5432/postgres?sslmode=require" --schema=public --no-owner --no-privileges --file="public_schema.sql"
psql `
  "postgresql://postgres:$($env:DB_PASSWORD)@db.$($env:PROJECT_ID_NEW).apiClient.co:5432/postgres?sslmode=require" `
  -f "public_schema.sql"

}

function Invoke-Format {
    Write-Host "Formatting source files with Prettier..." -ForegroundColor Green
    npx prettier --write "src/**/*.{js,jsx,ts,tsx,css,html,json}" "index.html" "*.json" --ignore-path .gitignore
}

function Invoke-FormatCheck {
    Write-Host "Checking formatting with Prettier..." -ForegroundColor Green
    npx prettier --check "src/**/*.{js,jsx,ts,tsx,css,html,json}" "index.html" "*.json" --ignore-path .gitignore
}

function Invoke-SetupHooks {
    Write-Host "Installing Git hooks..." -ForegroundColor Green
    Copy-Item scripts/hooks/pre-commit .git/hooks/pre-commit -Force
    Write-Host "Git hooks installed." -ForegroundColor Green
}

function Invoke-DockerBuild {
    Write-Host "Building Docker image easy-lims:latest..." -ForegroundColor Green
    docker build -t easy-lims:latest .
}

function Invoke-DockerRun {
    Invoke-DockerBuild
    Write-Host "Running Docker container easy-lims:latest on port 8000..." -ForegroundColor Green
    if (-not (Test-Path server/.env)) { New-Item -ItemType File -Path server/.env -Force }
    docker run -p 8000:8000 -e DATABASE_URL="$env:DATABASE_URL" --env-file server/.env easy-lims:latest
}

function Invoke-DbSetup {
    $py = Ensure-Venv
    Write-Host "Applying setup.sql to PostgreSQL database..." -ForegroundColor Green
    & $py scripts/apply_sql.py setup.sql
}

switch ($Target) {
    "help"             { Show-Help }
    "install"          { Invoke-Install }
    "build"            { Invoke-Build }
    "build-production" { Invoke-Build }
    "clean-build"      { Invoke-CleanBuild }
    "clean"            { Invoke-Clean }
    "dev"              { Invoke-Dev }
    "preview"          { Invoke-Preview }
    "stop"             { Invoke-Stop }
    "docker-build"     { Invoke-DockerBuild }
    "docker-run"       { Invoke-DockerRun }
    "android-install"  { Invoke-AndroidInstall }
    "android"          { Invoke-Android }
    "init-test"        { Invoke-InitTest -EnvFile $EnvFile }
    "test"             { Invoke-Test -EnvFile $EnvFile }
    "test-e2e"         { Invoke-TestE2E -EnvFile $EnvFile }
    "test-ui"          { Invoke-TestUI -EnvFile $EnvFile }
    "db-setup"         { Invoke-DbSetup }
    "db-dump"          { Invoke-DbDump }
    "format"           { Invoke-Format }
    "format-check"     { Invoke-FormatCheck }
    "setup-hooks"      { Invoke-SetupHooks }
    default {
        Write-Error "Unknown target: $Target"
        Show-Help
    }
}
