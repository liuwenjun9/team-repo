@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动冰箱管家...
python -m pip install -r requirements.txt -q
python app.py
pause
