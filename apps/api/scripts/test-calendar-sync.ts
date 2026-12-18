/**
 * Script de teste para Two-Way Sync com Google Calendar
 * 
 * Uso:
 * 1. Configurar variáveis abaixo
 * 2. Rodar: npx tsx scripts/test-calendar-sync.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ========================================
// CONFIGURAÇÃO - AJUSTE AQUI
// ========================================
const TENANT_ID = 'cmi35x3230000xnepebk81iap'; // Seu tenant ID
const TEST_MODE = 'info'; // 'info' | 'create-channel' | 'check-channels' | 'check-bookings'

async function main() {
  console.log('🔍 Two-Way Sync Test Script\n');

  switch (TEST_MODE) {
    case 'info':
      await showInfo();
      break;
    case 'create-channel':
      await createChannelInfo();
      break;
    case 'check-channels':
      await checkChannels();
      break;
    case 'check-bookings':
      await checkBookings();
      break;
    default:
      console.log('❌ TEST_MODE inválido');
  }
}

/**
 * Mostra informações sobre o tenant e conexões
 */
async function showInfo() {
  console.log('📊 Informações do Tenant\n');

  // Buscar tenant
  const tenant = await prisma.tenant.findUnique({
    where: { id: TENANT_ID },
    select: {
      id: true,
      name: true,
      slug: true,
    },
  });

  if (!tenant) {
    console.log('❌ Tenant não encontrado');
    return;
  }

  console.log('✅ Tenant:', tenant.name);
  console.log('   ID:', tenant.id);
  console.log('   Slug:', tenant.slug);
  console.log();

  // Buscar conexões do Google Calendar
  const connections = await prisma.calendarConnection.findMany({
    where: {
      tenantId: TENANT_ID,
      provider: 'GOOGLE',
    },
    select: {
      id: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
  });

  console.log('📅 Conexões do Google Calendar:', connections.length);
  connections.forEach((conn, i) => {
    console.log(`   ${i + 1}. ${conn.email}`);
    console.log(`      ID: ${conn.id}`);
    console.log(`      Ativo: ${conn.isActive ? '✅' : '❌'}`);
    console.log(`      Criado: ${conn.createdAt.toLocaleDateString()}`);
  });
  console.log();

  // Buscar canais de sync
  const channels = await prisma.calendarSyncChannel.findMany({
    where: { tenantId: TENANT_ID },
    select: {
      id: true,
      channelId: true,
      resourceId: true,
      expiration: true,
      active: true,
      syncToken: true,
    },
  });

  console.log('🔔 Canais de Sincronização:', channels.length);
  if (channels.length === 0) {
    console.log('   ⚠️  Nenhum canal criado ainda');
    console.log('   💡 Use TEST_MODE="create-channel" para instruções');
  } else {
    channels.forEach((ch, i) => {
      const hoursUntilExpiration = (ch.expiration.getTime() - Date.now()) / (1000 * 60 * 60);
      console.log(`   ${i + 1}. Canal ${ch.channelId.substring(0, 20)}...`);
      console.log(`      Resource ID: ${ch.resourceId}`);
      console.log(`      Expira em: ${hoursUntilExpiration.toFixed(1)}h`);
      console.log(`      Ativo: ${ch.active ? '✅' : '❌'}`);
      console.log(`      Sync Token: ${ch.syncToken ? '✅' : '❌'}`);
    });
  }
  console.log();

  // Buscar bookings sincronizados
  const bookings = await prisma.calendarBooking.findMany({
    where: {
      tenantId: TENANT_ID,
      providerEventId: { not: null },
    },
    select: {
      id: true,
      customerName: true,
      start: true,
      syncStatus: true,
      lastSyncedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  console.log('📆 Últimos Bookings Sincronizados:', bookings.length);
  bookings.forEach((booking, i) => {
    console.log(`   ${i + 1}. ${booking.customerName || 'Sem nome'}`);
    console.log(`      Data: ${booking.start.toLocaleString()}`);
    console.log(`      Status: ${booking.syncStatus || 'N/A'}`);
    console.log(`      Última sync: ${booking.lastSyncedAt?.toLocaleString() || 'Nunca'}`);
  });
  console.log();

  // Buscar conflitos
  const conflicts = await prisma.calendarSyncConflict.findMany({
    where: { tenantId: TENANT_ID },
    select: {
      id: true,
      conflictType: true,
      resolution: true,
      createdAt: true,
      resolvedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  console.log('⚠️  Conflitos:', conflicts.length);
  if (conflicts.length > 0) {
    conflicts.forEach((conflict, i) => {
      console.log(`   ${i + 1}. ${conflict.conflictType}`);
      console.log(`      Resolução: ${conflict.resolution || 'Pendente'}`);
      console.log(`      Criado: ${conflict.createdAt.toLocaleString()}`);
      console.log(`      Resolvido: ${conflict.resolvedAt ? '✅' : '❌'}`);
    });
  } else {
    console.log('   ✅ Nenhum conflito detectado');
  }
}

/**
 * Mostra instruções para criar canal
 */
async function createChannelInfo() {
  console.log('📝 Como Criar Watch Channel\n');

  // Buscar primeira conexão ativa
  const connection = await prisma.calendarConnection.findFirst({
    where: {
      tenantId: TENANT_ID,
      provider: 'GOOGLE',
      isActive: true,
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!connection) {
    console.log('❌ Nenhuma conexão ativa do Google Calendar encontrada');
    console.log('   Configure uma conexão primeiro em /settings/calendar');
    return;
  }

  console.log('✅ Conexão encontrada:', connection.email);
  console.log('   Connection ID:', connection.id);
  console.log();

  console.log('📋 Opção 1: Via TRPC (Frontend/Postman)\n');
  console.log('```typescript');
  console.log('const channel = await trpc.calendar.createSyncChannel.mutate({');
  console.log(`  connectionId: '${connection.id}',`);
  console.log(`  calendarId: 'primary' // ou ID específico`);
  console.log('});');
  console.log('```');
  console.log();

  console.log('📋 Opção 2: Via cURL\n');
  console.log('```bash');
  console.log('curl -X POST https://a3de812c9707.ngrok-free.app/trpc/calendar.createSyncChannel \\');
  console.log('  -H "Content-Type: application/json" \\');
  console.log('  -d \'{"connectionId":"' + connection.id + '","calendarId":"primary"}\'');
  console.log('```');
  console.log();

  console.log('💡 Após criar o canal, use TEST_MODE="check-channels" para verificar');
}

/**
 * Verifica status dos canais
 */
async function checkChannels() {
  console.log('🔔 Status dos Canais de Sincronização\n');

  const channels = await prisma.calendarSyncChannel.findMany({
    where: { tenantId: TENANT_ID },
    include: {
      calendarConnection: {
        select: {
          email: true,
        },
      },
    },
    orderBy: { expiration: 'asc' },
  });

  if (channels.length === 0) {
    console.log('❌ Nenhum canal encontrado');
    console.log('   Use TEST_MODE="create-channel" para instruções');
    return;
  }

  console.log(`✅ Total de canais: ${channels.length}\n`);

  channels.forEach((channel, i) => {
    const now = new Date();
    const hoursUntilExpiration = (channel.expiration.getTime() - now.getTime()) / (1000 * 60 * 60);
    const isExpired = channel.expiration < now;
    const needsRenewal = hoursUntilExpiration < 24;

    console.log(`Canal ${i + 1}:`);
    console.log(`  Email: ${channel.calendarConnection.email}`);
    console.log(`  Channel ID: ${channel.channelId}`);
    console.log(`  Resource ID: ${channel.resourceId}`);
    console.log(`  Calendar ID: ${channel.calendarId}`);
    console.log(`  Ativo: ${channel.active ? '✅' : '❌'}`);
    console.log(`  Expira em: ${hoursUntilExpiration.toFixed(1)}h ${isExpired ? '❌ EXPIRADO' : needsRenewal ? '⚠️  PRECISA RENOVAR' : '✅'}`);
    console.log(`  Sync Token: ${channel.syncToken ? '✅ Configurado' : '❌ Não configurado'}`);
    console.log(`  Criado: ${channel.createdAt.toLocaleString()}`);
    console.log();
  });

  // Estatísticas
  const activeChannels = channels.filter(ch => ch.active && ch.expiration > new Date());
  const expiredChannels = channels.filter(ch => ch.expiration < new Date());
  const needsRenewalChannels = channels.filter(ch => {
    const hours = (ch.expiration.getTime() - Date.now()) / (1000 * 60 * 60);
    return hours < 24 && hours > 0;
  });

  console.log('📊 Resumo:');
  console.log(`   Ativos: ${activeChannels.length}`);
  console.log(`   Expirados: ${expiredChannels.length}`);
  console.log(`   Precisam renovar: ${needsRenewalChannels.length}`);
}

/**
 * Verifica bookings sincronizados
 */
async function checkBookings() {
  console.log('📆 Status dos Bookings Sincronizados\n');

  const bookings = await prisma.calendarBooking.findMany({
    where: {
      tenantId: TENANT_ID,
      providerEventId: { not: null },
    },
    select: {
      id: true,
      customerName: true,
      start: true,
      end: true,
      providerEventId: true,
      providerEventEtag: true,
      syncStatus: true,
      lastSyncedAt: true,
      contentHash: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  if (bookings.length === 0) {
    console.log('❌ Nenhum booking sincronizado encontrado');
    console.log('   Crie um agendamento via bot para testar');
    return;
  }

  console.log(`✅ Total de bookings sincronizados: ${bookings.length}\n`);

  bookings.forEach((booking, i) => {
    const syncAge = booking.lastSyncedAt 
      ? Math.round((Date.now() - booking.lastSyncedAt.getTime()) / (1000 * 60))
      : null;

    console.log(`Booking ${i + 1}:`);
    console.log(`  Cliente: ${booking.customerName || 'Sem nome'}`);
    console.log(`  Data: ${booking.start.toLocaleString()}`);
    console.log(`  Provider Event ID: ${booking.providerEventId}`);
    console.log(`  Status: ${booking.syncStatus || 'N/A'}`);
    console.log(`  Última sync: ${booking.lastSyncedAt?.toLocaleString() || 'Nunca'} ${syncAge ? `(${syncAge} min atrás)` : ''}`);
    console.log(`  ETag: ${booking.providerEventEtag ? '✅' : '❌'}`);
    console.log(`  Content Hash: ${booking.contentHash ? '✅' : '❌'}`);
    console.log();
  });

  // Estatísticas por status
  const statusCounts = await prisma.calendarBooking.groupBy({
    by: ['syncStatus'],
    where: {
      tenantId: TENANT_ID,
      providerEventId: { not: null },
    },
    _count: true,
  });

  console.log('📊 Por Status:');
  statusCounts.forEach(stat => {
    console.log(`   ${stat.syncStatus || 'N/A'}: ${stat._count}`);
  });
}

// Executar
main()
  .catch((e) => {
    console.error('❌ Erro:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
