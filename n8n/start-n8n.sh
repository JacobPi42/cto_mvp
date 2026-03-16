#!/bin/sh

set -eu

n8n start &
bootstrap_pid=$!

attempt=0
until [ -f /home/node/.n8n/database.sqlite ]; do
  attempt=$((attempt + 1))
  if [ "${attempt}" -ge 60 ]; then
    echo "n8n bootstrap failed: database was not initialized"
    kill -TERM "${bootstrap_pid}" || true
    wait "${bootstrap_pid}" || true
    exit 1
  fi
  sleep 2
done

sleep 2
kill -TERM "${bootstrap_pid}" || true
wait "${bootstrap_pid}" || true

node /seed/seed-owner.js

exec n8n start
