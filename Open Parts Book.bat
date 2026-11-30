@echo off
rem Opens MRS Parts Book on this PC (needs Python). Keep this window open while using the app.
cd /d "%~dp0"
start "" http://localhost:5522
python -m http.server 5522 --bind 127.0.0.1
