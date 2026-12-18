import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const permissions = [
  // Agendamentos
  { name: 'view_bookings', description: 'Visualizar agendamentos', category: 'bookings' },
  { name: 'create_bookings', description: 'Criar novos agendamentos', category: 'bookings' },
  { name: 'edit_bookings', description: 'Editar agendamentos existentes', category: 'bookings' },
  { name: 'cancel_bookings', description: 'Cancelar agendamentos', category: 'bookings' },
  { name: 'delete_bookings', description: 'Excluir agendamentos', category: 'bookings' },

  // Usuários
  { name: 'view_users', description: 'Visualizar usuários', category: 'users' },
  { name: 'create_users', description: 'Criar novos usuários', category: 'users' },
  { name: 'edit_users', description: 'Editar dados de usuários', category: 'users' },
  { name: 'delete_users', description: 'Excluir usuários do sistema', category: 'users' },
  { name: 'manage_roles', description: 'Gerenciar perfis e permissões', category: 'users' },

  // Serviços
  { name: 'view_services', description: 'Visualizar serviços', category: 'services' },
  { name: 'create_services', description: 'Criar novos serviços', category: 'services' },
  { name: 'edit_services', description: 'Editar serviços existentes', category: 'services' },
  { name: 'delete_services', description: 'Excluir serviços', category: 'services' },

  // Relatórios
  { name: 'view_reports', description: 'Visualizar relatórios e métricas', category: 'reports' },
  { name: 'export_reports', description: 'Exportar dados de relatórios', category: 'reports' },

  // CRM
  { name: 'view_leads', description: 'Visualizar leads', category: 'crm' },
  { name: 'manage_leads', description: 'Criar, editar e excluir leads', category: 'crm' },
  { name: 'view_deals', description: 'Visualizar negócios', category: 'crm' },
  { name: 'manage_deals', description: 'Criar, editar e excluir negócios', category: 'crm' },
  { name: 'view_contacts', description: 'Visualizar contatos', category: 'crm' },
  { name: 'manage_contacts', description: 'Criar, editar e excluir contatos', category: 'crm' },

  // Configurações
  { name: 'view_settings', description: 'Visualizar configurações', category: 'settings' },
  { name: 'manage_settings', description: 'Gerenciar configurações do sistema', category: 'settings' },
  { name: 'manage_integrations', description: 'Gerenciar integrações', category: 'settings' },

  // Inbox
  { name: 'view_inbox', description: 'Visualizar mensagens', category: 'inbox' },
  { name: 'send_messages', description: 'Enviar mensagens', category: 'inbox' },
  { name: 'manage_conversations', description: 'Gerenciar conversas', category: 'inbox' },
];

async function seedPermissions() {
  console.log('🌱 Seeding permissions...');

  try {
    for (const permission of permissions) {
      await (prisma as any).permission.upsert({
        where: { name: permission.name },
        update: {},
        create: permission,
      });
    }

    console.log(`✅ Created/updated ${permissions.length} permissions`);
    console.log('✨ Done!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seedPermissions();
