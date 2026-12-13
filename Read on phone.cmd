@echo off
title Velocireader - Wi-Fi preview
echo Connect your phone to the same trusted Wi-Fi as this PC.
echo Open a network address shown below in your phone browser.
echo Keep this window open while reading. Close it to stop sharing the app.
echo.
node "%~dp0scripts\serve.js" --lan
if errorlevel 1 pause
