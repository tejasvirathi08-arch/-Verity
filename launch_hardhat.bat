@echo off
cd /d "%~dp0" || exit /b 1
call ".\node_modules\.bin\hardhat.cmd" node --hostname 127.0.0.1 --port 8545
