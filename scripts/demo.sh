#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/mongo.sh
export MONGO_URI='mongodb://127.0.0.1:27018/resilience_demo?directConnection=true'
export JWT_SECRET="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
export LOCAL_DEMO=true VITE_DEMO=true VITE_API_URL=/api
npm --prefix frontend run build
cd backend
exec node demo.js
