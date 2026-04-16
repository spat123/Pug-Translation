@echo off
rem Переходим в директорию, где находится этот .bat файл
cd /d "%~dp0"

echo Starting Figma plugin build...
bun run build

echo.
echo Build process finished. Press any key to close this window...
pause > nul 