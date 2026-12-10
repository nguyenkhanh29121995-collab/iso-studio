@echo off
rem Build from source, run the tests and pack the results into build-result.zip (see tools\build_and_report.py)
cd /d "%~dp0.."
py -3 tools\build_and_report.py %*
echo.
pause
