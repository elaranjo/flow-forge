import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const connection = await (prisma as any).calendarConnection.findFirst({
    where: {
      tenantId: 'cmi35x3230000xnepebk81iap',
      provider: 'GOOGLE',
    },
    select: {
      id: true,
      provider: true,
      createdAt: true,
    },
  });

  if (!connection) {
    console.log('❌ Nenhuma conexão do Google Calendar encontrada');
    console.log('Configure uma conexão primeiro em /settings/calendar');
    process.exit(1);
  }

  console.log('✅ Conexão encontrada!');
  console.log('Connection ID:', connection.id);
  console.log('Provider:', connection.provider);
  console.log('Criado em:', connection.createdAt);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
