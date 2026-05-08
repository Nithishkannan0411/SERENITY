@echo off
title Serenity - Frontend
cd /d "%~dp0"
echo Starting Frontend...
"C:\Program Files\nodejs\node.exe" node_modules\vite\bin\vite.js --host
