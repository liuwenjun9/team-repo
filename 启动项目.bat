@echo off
setlocal
cd /d "%~dp0"

echo ========================================
echo   BINGXIANG GUANJIA - AI Fridge Manager
echo ========================================
echo.

echo [1/4] Checking dependencies...
if not exist "node_modules" (
  echo Installing root dependencies...
  call npm install
  if errorlevel 1 goto error
)
if not exist "backend\node_modules\.bin\nest.cmd" (
  echo Installing backend dependencies...
  call npm --prefix backend install
  if errorlevel 1 goto error
)
if not exist "frontend\node_modules\.bin\vite.cmd" (
  echo Installing frontend dependencies...
  call npm --prefix frontend install
  if errorlevel 1 goto error
)

echo.
echo [2/4] Preparing environment...
if not exist "backend\.env" (
  echo Creating backend\.env from .env.example...
  copy /Y "backend\.env.example" "backend\.env" >nul
)

echo.
echo [3/4] Syncing local database...
call npm run db:push
if errorlevel 1 goto error
call npm run db:seed
if errorlevel 1 goto error

echo.
echo [4/4] Starting app...

netstat -ano | findstr ":3000" | findstr "LISTENING" >nul
if not errorlevel 1 goto portbusy
netstat -ano | findstr ":5173" | findstr "LISTENING" >nul
if not errorlevel 1 goto portbusy

echo   Frontend: http://localhost:5173
echo   Backend : http://localhost:3000/api
echo.
echo Close this window to stop the app.
echo.
call npm run dev

echo.
echo The app has stopped.
pause
exit /b 0

:portbusy
echo.
echo [WARN] Port 3000 or 5173 is already in use.
echo The app may already be running: http://localhost:5173
echo Close the old window (or stop the old process), then run this file again.
pause
exit /b 1

:error
echo.
echo [ERROR] Startup failed. Please read the message above.
pause
exit /b 1
