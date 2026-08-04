#!/bin/bash
# Start EduNet with auto-restart
cd "$(dirname "$0")/backend"
while true; do
  echo "[$(date)] Starting EduNet server..."
  node server.js
  EXIT_CODE=$?
  echo "[$(date)] Server exited with code $EXIT_CODE, restarting in 3s..." >> /tmp/edunet-server.log
  sleep 3
done