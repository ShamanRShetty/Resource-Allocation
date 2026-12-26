#!/usr/bin/env bash
set -euo pipefail
# A separate local replica set supports transactions without touching standalone MongoDB.
if docker container inspect relief-rs >/dev/null 2>&1; then
  docker start relief-rs >/dev/null
else
  docker run -d --ulimit nofile=8192:16384 --name relief-rs --hostname relief-rs -v relief-rs-data:/data/db \
    -p 127.0.0.1:27018:27018 mongo:8.0.12 --replSet rs0 --port 27018
fi
for attempt in {1..30}; do
  if docker exec relief-rs mongosh --port 27018 --quiet --eval '
    if (!db.hello().setName && db.hello().isreplicaset) rs.initiate();
    quit(db.hello().isWritablePrimary && db.hello().setName === "rs0" ? 0 : 1)
  '; then exit 0; fi
  sleep 1
done
echo "Replica set rs0 did not elect a primary on port 27018" >&2
exit 1
