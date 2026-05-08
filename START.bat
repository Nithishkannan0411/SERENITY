@echo off
chcp 65001 >nul 2>&1
title Serenity Launcher

cd /d "%~dp0"

echo.
echo ================================================
echo   SERENITY - AI Companion
echo ================================================
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found!
    echo Please install Python from https://python.org
    pause
    exit /b 1
)
echo [OK] Python found

REM Check Node
if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE=C:\Program Files\nodejs\node.exe"
    echo [OK] Node found
) else (
    where node >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Node.js not found!
        echo Please install Node.js from https://nodejs.org
        pause
        exit /b 1
    )
    set "NODE=node"
    echo [OK] Node found
)

REM Check Ollama
curl -s http://localhost:11434 >nul 2>&1
if errorlevel 1 (
    echo.
    echo [WARNING] Ollama doesn't seem to be running.
    echo Please run: ollama serve
    echo.
)

REM Kill existing processes on ports
echo.
echo [INFO] Clearing ports 8000 and 8080...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :8000 ^| findstr LISTENING') do (
    echo     Killing process %%a on port 8000
    taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :8080 ^| findstr LISTENING') do (
    echo     Killing process %%a on port 8080
    taskkill /F /PID %%a >nul 2>&1
)

timeout /t 2 >nul

echo.
echo [INFO] Starting Backend on port 8000...
start "Serenity-Backend" cmd /k "python -m uvicorn server:app --host 0.0.0.0 --port 8000"

echo [INFO] Waiting for backend to start...
for /L %%i in (1,1,10) do (
    curl -s http://localhost:8000/api/health >nul 2>&1
    if not errorlevel 1 goto :backend_ready
    timeout /t 1 >nul
)
echo [ERROR] Backend failed to start!
pause
exit /b 1

:backend_ready
echo [OK] Backend is running!

echo.
echo [INFO] Starting Frontend on port 8080...
start "Serenity-Frontend" cmd /k "cd /d \"%~dp0\" && \"%NODE%\" node_modules\\vite\\bin\\vite.js --host"

echo [INFO] Waiting for frontend to start...
for /L %%i in (1,1,15) do (
    curl -s http://localhost:8080 >nul 2>&1
    if not errorlevel 1 goto :frontend_ready
    timeout /t 1 >nul
)
echo [WARNING] Frontend might still be starting...

:frontend_ready
echo [OK] Frontend is running!
echo.
echo ================================================
echo   ALL SERVICES STARTED!
echo ================================================
echo.
echo   Open your browser and go to:
echo.
echo   >>> http://localhost:8080 <<<
echo.
echo   This window will stay open.
echo   Close it or press Ctrl+C to stop services.
echo ================================================

REM Open browser
start http://localhost:8080

REM Keep window open and monitor
:monitor
timeout /t 5 >nul
curl -s http://localhost:8000/api/health >nul 2>&1
if errorlevel 1 (
    echo.
    echo [ERROR] Backend stopped!
    goto :end
)
curl -s http://localhost:8080 >nul 2>&1
if errorlevel 1 (
    echo.
    echo [WARNING] Frontend stopped!
    goto :end
)
goto :monitor

:end
echo.
echo Services stopped. Press any key to exit...
pause >nul
