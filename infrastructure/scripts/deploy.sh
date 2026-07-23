#!/usr/bin/env bash
# PaySwap Deployment Helper
#
# Usage:
#   ./infrastructure/scripts/deploy.sh local      # docker-compose up
#   ./infrastructure/scripts/deploy.sh build      # build docker images
#   ./infrastructure/scripts/deploy.sh migrate    # run prisma migrations
#   ./infrastructure/scripts/deploy.sh seed       # run seed script
#   ./infrastructure/scripts/deploy.sh down       # stop containers

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

cmd="${1:-help}"

case "$cmd" in
  local)
    echo "▶ Starting PaySwap stack with docker-compose..."
    docker compose up -d
    echo "✓ Stack running. API: http://localhost:3000"
    docker compose ps
    ;;
  build)
    echo "▶ Building Docker images..."
    docker compose build
    echo "✓ Build complete."
    ;;
  migrate)
    echo "▶ Running Prisma migrations..."
    docker compose run --rm db-migrate
    echo "✓ Migrations applied."
    ;;
  seed)
    echo "▶ Running seed script..."
    docker compose run --rm api bun run db:seed
    echo "✓ Seed complete."
    ;;
  down)
    echo "▶ Stopping containers..."
    docker compose down
    echo "✓ Stopped."
    ;;
  logs)
    docker compose logs -f api
    ;;
  help|*)
    cat <<EOF
PaySwap Deployment Helper

Commands:
  local     Start the full stack (postgres + api) with docker-compose
  build     Build Docker images
  migrate   Run Prisma migrations against the database
  seed      Run the database seed script
  down      Stop and remove containers
  logs      Tail API logs

Examples:
  ./infrastructure/scripts/deploy.sh local
  ./infrastructure/scripts/deploy.sh migrate
  ./infrastructure/scripts/deploy.sh seed
EOF
    ;;
esac
