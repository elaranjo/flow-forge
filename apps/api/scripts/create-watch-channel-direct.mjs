/**
 * Script para criar watch channel diretamente via serviço
 * Uso: node scripts/create-watch-channel-direct.mjs
 */

import { PrismaClient } from '@prisma/client';
import { google } from 'googleapis';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

const TENANT_ID = 'cmi35x3230000xnepebk81iap';
const CONNECTION_ID = 'cmimfpkvj0001xnvlyumpjnao';
const CALENDAR_ID = 'primary';
const API_URL = 'https://a3de812c9707.ngrok-free.app';

async function createWatchChannel() {
  console.log('🔍 Buscando conexão do Google Calendar...\n');

  // Buscar conexão
  const connection = await prisma.calendarConnection.findUnique({
    where: { id: CONNECTION_ID },
  });

  if (!connection) {
    console.error('❌ Conexão não encontrada');
    process.exit(1);
  }

  if (connection.tenantId !== TENANT_ID) {
    console.error('❌ Conexão não pertence ao tenant especificado');
    process.exit(1);
  }

  console.log('✅ Conexão encontrada');
  console.log('   Provider:', connection.provider);
  console.log('   Tenant ID:', connection.tenantId);
  console.log('');

  // Configurar OAuth2
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: connection.accessToken,
    refresh_token: connection.refreshToken,
  });

  const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

  // Gerar IDs únicos
  const channelId = `flowforge-${TENANT_ID}-${Date.now()}`;
  const webhookUrl = `${API_URL}/api/calendar/webhook`;

  console.log('📡 Criando watch channel...');
  console.log('   Channel ID:', channelId);
  console.log('   Webhook URL:', webhookUrl);
  console.log('   Calendar ID:', CALENDAR_ID);
  console.log('');

  try {
    // Criar watch channel no Google
    const response = await calendar.events.watch({
      calendarId: CALENDAR_ID,
      requestBody: {
        id: channelId,
        type: 'web_hook',
        address: webhookUrl,
      },
    });

    const resourceId = response.data.resourceId;
    const expiration = new Date(parseInt(response.data.expiration));

    console.log('✅ Watch channel criado no Google!');
    console.log('   Resource ID:', resourceId);
    console.log('   Expira em:', expiration.toLocaleString());
    console.log('');

    // Salvar no banco
    console.log('💾 Salvando no banco de dados...');

    const channel = await prisma.calendarSyncChannel.create({
      data: {
        tenantId: TENANT_ID,
        connectionId: CONNECTION_ID,
        channelId,
        resourceId,
        calendarId: CALENDAR_ID,
        expiration,
        active: true,
      },
    });

    console.log('✅ Canal salvo no banco!');
    console.log('');
    console.log('🎉 Watch channel criado com sucesso!');
    console.log('');
    console.log('📋 Detalhes:');
    console.log('   Channel ID:', channel.channelId);
    console.log('   Resource ID:', channel.resourceId);
    console.log('   Expira em:', channel.expiration.toLocaleString());
    console.log('   Horas até expirar:', Math.round((channel.expiration.getTime() - Date.now()) / (1000 * 60 * 60)));
    console.log('');
    console.log('✅ Two-way sync está ATIVO!');
    console.log('');
    console.log('📝 Próximos passos:');
    console.log('   1. Criar um evento via bot do Telegram');
    console.log('   2. Verificar se aparece no Google Calendar');
    console.log('   3. Editar o evento no Google Calendar');
    console.log('   4. Verificar se atualiza no Ciberforge');

  } catch (error) {
    console.error('❌ Erro ao criar watch channel:', error.message);
    if (error.response?.data) {
      console.error('   Detalhes:', JSON.stringify(error.response.data, null, 2));
    }
    process.exit(1);
  }
}

createWatchChannel()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
