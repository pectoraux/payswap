#!/bin/bash
# Vercel postbuild script — pushes Prisma schema to the database.
# This runs after the build completes but before deployment goes live.

echo "🔧 Running Prisma generate..."
npx prisma generate

echo "🔧 Pushing schema to database..."
npx prisma db push --accept-data-loss

echo "✅ Database schema deployed."
