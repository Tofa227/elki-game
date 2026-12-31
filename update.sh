#!/usr/bin/env bash
# Установка и обновление: bash update.sh
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
if [ ! -f .env ]; then
  IP="${IP:-$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -1)}"
  [ -n "$IP" ] || { echo "Не определил IP. Запусти так: IP=192.168.1.101 bash update.sh"; exit 1; }
  P="${PORT:-8777}"; printf 'PORT=%s\nPUBLIC_URL=http://%s:%s\n' "$P" "$IP" "$P" > .env
fi
D="docker"; docker info >/dev/null 2>&1 || D="sudo docker"
$D compose up -d --force-recreate
URL="$(sed -n 's/^PUBLIC_URL=//p' .env)"
for i in $(seq 1 30); do
  if curl -fs "$URL/tv" >/dev/null 2>&1; then echo; echo "Готово! Телевизор: $URL/tv"; exit 0; fi; sleep 2; done
echo "Контейнер не ответил, вот лог:"; $D logs --tail 30 elki; exit 1
