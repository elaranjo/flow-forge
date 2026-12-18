#!/bin/bash

# Script para abrir Prisma Studio com as variáveis de ambiente corretas
# Uso: ./scripts/studio.sh

cd "$(dirname "$0")/.."

export DATABASE_URL="postgresql://neondb_owner:npg_YyTp5j9CEQVX@ep-falling-silence-a40jmbwa-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"

echo "🚀 Abrindo Prisma Studio..."
echo "📊 Database: Neon PostgreSQL"
echo ""

npx prisma studio
