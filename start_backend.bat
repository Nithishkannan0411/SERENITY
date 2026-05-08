@echo off
title Serenity - Backend
cd /d "%~dp0"
echo Starting Backend (API)...
python -m uvicorn server:app --host 0.0.0.0 --port 8000
