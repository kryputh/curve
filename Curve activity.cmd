@echo off
cd /d "%~dp0"
title Curve activity
node --env-file-if-exists=output/production.env scripts/curve-activity.mjs
if errorlevel 1 pause
