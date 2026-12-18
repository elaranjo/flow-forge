#!/bin/bash

# Script para criar watch channel do Google Calendar
# Uso: ./scripts/create-watch-channel.sh [CONNECTION_ID]

# Configurações
API_URL="https://a3de812c9707.ngrok-free.app"
TENANT_ID="cmi35x3230000xnepebk81iap"

echo "🔍 Buscando Connection ID..."

# Se não foi passado como argumento, buscar do banco
if [ -z "$1" ]; then
  echo "❌ Connection ID não fornecido"
  echo ""
  echo "📋 Para obter o Connection ID, execute no Prisma Studio:"
  echo ""
  echo "SELECT id FROM \"CalendarConnection\""
  echo "WHERE \"tenantId\" = '$TENANT_ID'"
  echo "  AND provider = 'GOOGLE';"
  echo ""
  echo "Depois execute:"
  echo "./scripts/create-watch-channel.sh [CONNECTION_ID]"
  exit 1
fi

CONNECTION_ID="$1"

echo "✅ Connection ID: $CONNECTION_ID"
echo ""
echo "📡 Criando watch channel..."
echo ""

# Criar watch channel via TRPC
curl -X POST "$API_URL/trpc/calendar.createSyncChannel" \
  -H "Content-Type: application/json" \
  -d "{
    \"connectionId\": \"$CONNECTION_ID\",
    \"calendarId\": \"primary\"
  }" \
  | jq '.'

echo ""
echo "✅ Pronto!"
echo ""
echo "📋 Para verificar o canal criado, execute:"
echo ""
echo "SELECT * FROM \"CalendarSyncChannel\""
echo "WHERE \"tenantId\" = '$TENANT_ID';"
