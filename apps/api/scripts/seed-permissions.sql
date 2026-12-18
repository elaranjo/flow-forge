-- Seed permissions for Ciberforge
-- Run with: npx prisma db execute --file scripts/seed-permissions.sql --schema prisma/schema.prisma

INSERT INTO "Permission" (id, name, description, category, "createdAt") VALUES
  (gen_random_uuid(), 'view_bookings', 'Visualizar agendamentos', 'bookings', NOW()),
  (gen_random_uuid(), 'create_bookings', 'Criar novos agendamentos', 'bookings', NOW()),
  (gen_random_uuid(), 'edit_bookings', 'Editar agendamentos existentes', 'bookings', NOW()),
  (gen_random_uuid(), 'cancel_bookings', 'Cancelar agendamentos', 'bookings', NOW()),
  (gen_random_uuid(), 'delete_bookings', 'Excluir agendamentos', 'bookings', NOW()),
  
  (gen_random_uuid(), 'view_users', 'Visualizar usuários', 'users', NOW()),
  (gen_random_uuid(), 'create_users', 'Criar novos usuários', 'users', NOW()),
  (gen_random_uuid(), 'edit_users', 'Editar dados de usuários', 'users', NOW()),
  (gen_random_uuid(), 'delete_users', 'Excluir usuários do sistema', 'users', NOW()),
  (gen_random_uuid(), 'manage_roles', 'Gerenciar perfis e permissões', 'users', NOW()),
  
  (gen_random_uuid(), 'view_services', 'Visualizar serviços', 'services', NOW()),
  (gen_random_uuid(), 'create_services', 'Criar novos serviços', 'services', NOW()),
  (gen_random_uuid(), 'edit_services', 'Editar serviços existentes', 'services', NOW()),
  (gen_random_uuid(), 'delete_services', 'Excluir serviços', 'services', NOW()),
  
  (gen_random_uuid(), 'view_reports', 'Visualizar relatórios e métricas', 'reports', NOW()),
  (gen_random_uuid(), 'export_reports', 'Exportar dados de relatórios', 'reports', NOW()),
  
  (gen_random_uuid(), 'view_leads', 'Visualizar leads', 'crm', NOW()),
  (gen_random_uuid(), 'manage_leads', 'Criar, editar e excluir leads', 'crm', NOW()),
  (gen_random_uuid(), 'view_deals', 'Visualizar negócios', 'crm', NOW()),
  (gen_random_uuid(), 'manage_deals', 'Criar, editar e excluir negócios', 'crm', NOW()),
  (gen_random_uuid(), 'view_contacts', 'Visualizar contatos', 'crm', NOW()),
  (gen_random_uuid(), 'manage_contacts', 'Criar, editar e excluir contatos', 'crm', NOW()),
  
  (gen_random_uuid(), 'view_settings', 'Visualizar configurações', 'settings', NOW()),
  (gen_random_uuid(), 'manage_settings', 'Gerenciar configurações do sistema', 'settings', NOW()),
  (gen_random_uuid(), 'manage_integrations', 'Gerenciar integrações', 'settings', NOW()),
  
  (gen_random_uuid(), 'view_inbox', 'Visualizar mensagens', 'inbox', NOW()),
  (gen_random_uuid(), 'send_messages', 'Enviar mensagens', 'inbox', NOW()),
  (gen_random_uuid(), 'manage_conversations', 'Gerenciar conversas', 'inbox', NOW())
ON CONFLICT (name) DO NOTHING;
