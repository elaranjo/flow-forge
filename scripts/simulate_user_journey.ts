/**
 * FlowForge - End-to-End User Simulation Script
 * 
 * Simula a experiência completa de um usuário comum operando na plataforma:
 * 1. Provisionamento de um Tenant dedicado de teste
 * 2. Login e autenticação como usuário da organização
 * 3. Gestão comercial (Empresas, Contatos, Leads, Notas, Conversão para Deals)
 * 4. Gestão de funil de vendas (Kanban, movimentação de estágios, fechamento Won)
 * 5. Gestão de rotina operacional (Criação e conclusão de Tarefas)
 * 6. Atendimento Omnichannel (Caixa de Entrada, envio de resposta, encerramento)
 * 7. Configurações de negócio (Campos customizados e regras de automação)
 * 8. Consulta de métricas em tempo real no Dashboard
 * 9. Auditoria de isolamento multi-tenant
 */

import { Client } from 'pg';

const API_BASE = 'http://localhost:3006';

interface ApiResponse<T = any> {
  result?: {
    data: {
      json: T;
    };
  };
  error?: {
    json: {
      message: string;
      code: number;
      data?: any;
    };
  };
}

class UserClient {
  public token: string = '';
  public tenantId: string = '';
  public userId: string = '';
  public email: string = '';

  constructor(public name: string) {}

  async login(email: string, password: string): Promise<void> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Login failed for ${email}: ${err}`);
    }

    const data = await res.json();
    this.token = data.access_token;
    this.userId = data.user.id;
    this.email = data.user.email;
    this.tenantId = data.user.tenantId;
  }

  async query<T = any>(path: string, input?: any): Promise<T> {
    let url = `${API_BASE}/trpc/${path}`;
    if (input !== undefined) {
      const param = encodeURIComponent(JSON.stringify({ json: input }));
      url += `?input=${param}`;
    }

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.token}`,
      },
    });

    const data: ApiResponse<T> = await res.json();
    if (data.error) {
      throw new Error(`Query [${path}] failed: ${data.error.json.message}`);
    }

    return data.result!.data.json;
  }

  async mutate<T = any>(path: string, input: any): Promise<T> {
    const url = `${API_BASE}/trpc/${path}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ json: input }),
    });

    const data: ApiResponse<T> = await res.json();
    if (data.error) {
      throw new Error(`Mutation [${path}] failed: ${data.error.json.message}`);
    }

    return data.result!.data.json;
  }
}

async function runSimulation() {
  console.log('\n=============================================================');
  console.log('🚀 INICIANDO SIMULAÇÃO COMPLETA DE USUÁRIO NA PLATAFORMA');
  console.log('=============================================================\n');

  const root = new UserClient('Root Admin');
  const user = new UserClient('Mariana Oliveira (Usuária Comum)');

  // -------------------------------------------------------------------------
  // FASE 1: PROVISIONAMENTO DO NOVO TENANT DEDICADO
  // -------------------------------------------------------------------------
  console.log('📦 FASE 1: Provisionamento do novo Tenant dedicado...');
  await root.login('root@flowforge.com', 'FlowForge!2024');
  console.log(`✅ Root autenticado (ID: ${root.userId}, Tenant: ${root.tenantId})`);

  const testSlug = `inovalog-${Date.now().toString().slice(-6)}`;
  const testTenantInput = {
    name: 'InovaLog Logística & Transportes Ltda',
    slug: testSlug,
    plan: 'PRO' as const,
    language: 'pt',
    adminName: 'Mariana Oliveira',
    adminEmail: `mariana.${testSlug}@inovalog.com.br`,
    adminPassword: 'InovaLog#2026!Segura',
    seedDefaultPipeline: true,
  };

  console.log(`Criando organização "${testTenantInput.name}" (slug: ${testSlug})...`);
  const provisionResult = await root.mutate('admin.tenants.provision', testTenantInput);
  const newTenantId = provisionResult.tenant.id;
  console.log(`✅ Tenant criado com sucesso! ID: ${newTenantId}`);
  console.log(`   Admin inicial: ${provisionResult.user.email}`);

  // -------------------------------------------------------------------------
  // FASE 2: LOGIN DA USUÁRIA COMUM NO NOVO TENANT
  // -------------------------------------------------------------------------
  console.log('\n👤 FASE 2: Autenticação da usuária comum...');
  await user.login(testTenantInput.adminEmail, testTenantInput.adminPassword);
  console.log(`✅ Usuária autenticada com sucesso!`);
  console.log(`   Nome: ${user.name}`);
  console.log(`   Email: ${user.email}`);
  console.log(`   Tenant ID: ${user.tenantId}`);

  // Checar dados do Tenant
  const tenantInfo = await user.query('tenant.getTenant');
  console.log(`✅ Consulta de Tenant confirmada: "${tenantInfo.tenant.name}" (Plano: ${tenantInfo.tenant.plan})`);

  // -------------------------------------------------------------------------
  // FASE 3: PIPELINE DE VENDAS & ESTÁGIOS
  // -------------------------------------------------------------------------
  console.log('\n🎯 FASE 3: Configuração de Pipelines e Estágios...');
  const pipelines = await user.query('pipelines.listPipelines');
  console.log(`✅ Pipelines encontradas: ${pipelines.length}`);
  const salesPipeline = pipelines[0];
  console.log(`   Pipeline ativa: "${salesPipeline.name}" (ID: ${salesPipeline.id})`);

  const stages = await user.query('pipelines.listStages', { pipelineId: salesPipeline.id });
  console.log(`✅ Estágios padrão criados (${stages.length} etapas):`);
  stages.forEach((s: any) => console.log(`   [${s.order}] ${s.name} (ID: ${s.id})`));

  // Adicionar um estágio personalizado da InovaLog: "Diagnóstico Operacional"
  console.log('Adicionando estágio customizado: "Diagnóstico Operacional"...');
  const customStage = await user.mutate('pipelines.createStage', {
    name: 'Diagnóstico Operacional',
    order: stages.length,
    pipelineId: salesPipeline.id,
  });
  console.log(`✅ Estágio customizado criado: "${customStage.name}" (ID: ${customStage.id})`);

  // -------------------------------------------------------------------------
  // FASE 4: GESTÃO DE EMPRESAS (COMPANIES)
  // -------------------------------------------------------------------------
  console.log('\n🏢 FASE 4: Cadastro de Empresas no CRM...');
  const company1 = await user.mutate('companies.create', {
    name: 'Varejo Express Distribuição S.A.',
    industry: 'Varejo & E-Commerce',
    size: '200-500',
    website: 'https://varejoexpress.com.br',
  });
  console.log(`✅ Empresa 1 criada: "${company1.name}" (ID: ${company1.id})`);

  const company2 = await user.mutate('companies.create', {
    name: 'AgroBrasil Grãos & Exportação',
    industry: 'Agronegócio & Commodities',
    size: '1000+',
    website: 'https://agrobrasil.com.br',
  });
  console.log(`✅ Empresa 2 criada: "${company2.name}" (ID: ${company2.id})`);

  const companyList = await user.query('companies.list');
  console.log(`✅ Listagem de empresas: ${companyList.length} empresas cadastradas no tenant.`);

  // -------------------------------------------------------------------------
  // FASE 5: GESTÃO DE CONTATOS (CONTACTS)
  // -------------------------------------------------------------------------
  console.log('\n👥 FASE 5: Cadastro de Contatos Comerciais...');
  const contact1 = await user.mutate('contacts.create', {
    name: 'Carlos Mendes',
    position: 'Diretor de Suprimentos',
    email: 'carlos.mendes@varejoexpress.com.br',
    phone: '+55 11 98765-4321',
    type: 'B2B',
    companyId: company1.id,
  });
  console.log(`✅ Contato 1 criado: "${contact1.name}" (${contact1.position})`);

  const contact2 = await user.mutate('contacts.create', {
    name: 'Juliana Paes',
    position: 'Gerente de Logística Integrada',
    email: 'juliana.paes@agrobrasil.com.br',
    phone: '+55 65 99876-5432',
    type: 'B2B',
    companyId: company2.id,
  });
  console.log(`✅ Contato 2 criado: "${contact2.name}" (${contact2.position})`);

  const contactList = await user.query('contacts.list');
  console.log(`✅ Listagem de contatos: ${contactList.length} contatos vinculados.`);

  // -------------------------------------------------------------------------
  // FASE 6: PROSPECÇÃO, QUALIFICAÇÃO & CONVERSÃO DE LEADS
  // -------------------------------------------------------------------------
  console.log('\n📈 FASE 6: Prospecção, Notas e Conversão de Leads...');
  const lead1 = await user.mutate('leads.create', {
    name: 'Expansão de Frota Sudeste',
    company: company1.name,
    email: contact1.email,
    status: 'NEW',
  });
  console.log(`✅ Lead criado: "${lead1.name}" (Status: ${lead1.status})`);

  // Adicionar nota ao Lead
  const note = await user.mutate('notes.create', {
    entityType: 'LEAD',
    entityId: lead1.id,
    content: 'Cliente solicitou cotação urgente para 15 carretas dedicadas no trecho Paulínia - Santos.',
  });
  console.log(`✅ Nota adicionada ao Lead: "${note.content}"`);

  // Qualificar o Lead (mover para IN_PROGRESS)
  await user.mutate('leads.update', {
    id: lead1.id,
    data: { status: 'IN_PROGRESS' },
  });
  console.log(`✅ Lead qualificado com sucesso.`);

  // Converter Lead para Oportunidade (Deal)
  const convertRes = await user.mutate('leads.convertToDeal', {
    leadId: lead1.id,
    title: 'Contrato Dedicado Malha Sudeste',
    value: 185000,
    pipelineStageId: customStage.id,
  });
  const convertedDeal = convertRes.deal;
  console.log(`🎉 Lead convertido com sucesso em Oportunidade: "${convertedDeal.title}" (R$ ${convertedDeal.value})`);

  // -------------------------------------------------------------------------
  // FASE 7: FUNIL DE VENDAS & GESTÃO DE DEALS (KANBAN)
  // -------------------------------------------------------------------------
  console.log('\n💼 FASE 7: Operação do Funil de Vendas (Deals / Kanban)...');
  
  // Criar uma segunda oportunidade diretamente no funil
  const deal2 = await user.mutate('deals.create', {
    title: 'Operação Graneleira Safra 2026',
    value: 450000,
    status: 'QUALIFIED',
    companyId: company2.id,
    contactId: contact2.id,
    pipelineStageId: customStage.id,
  });
  console.log(`✅ Oportunidade 2 criada: "${deal2.title}" (R$ ${deal2.value})`);

  // Listar todas as oportunidades ativas
  const dealsFilter = await user.query('deals.filter', { limit: 50 });
  console.log(`✅ Deals no funil: ${dealsFilter.data.length} negócios ativos. Valor total: R$ ${(dealsFilter.data.reduce((acc: number, d: any) => acc + (d.value || 0), 0)).toLocaleString('pt-BR')}`);

  // Simular movimentação no Kanban: Avançar o contrato da Varejo Express
  console.log('Movendo deal pelo funil de vendas...');
  
  // Encontrar estágio "Fechado / Ganho" ou último
  const updatedStages = await user.query('pipelines.listStages', { pipelineId: salesPipeline.id });
  const wonStage = updatedStages.find((s: any) => s.name.toLowerCase().includes('ganho') || s.name.toLowerCase().includes('won')) || updatedStages[updatedStages.length - 1];

  // Fechar o negócio como WON (Ganho!)
  const closedDeal = await user.mutate('deals.update', {
    id: convertedDeal.id,
    data: {
      status: 'WON',
      pipelineStageId: wonStage.id,
    },
  });
  console.log(`🏆 Deal fechado com sucesso! Título: "${closedDeal.title}", Status: ${closedDeal.status}, Estágio: ${wonStage.name}`);

  // -------------------------------------------------------------------------
  // FASE 8: GESTÃO DE TAREFAS OPERACIONAIS (TASKS)
  // -------------------------------------------------------------------------
  console.log('\n📋 FASE 8: Gestão de Tarefas Operacionais...');
  const task1 = await user.mutate('tasks.create', {
    title: 'Emitir contrato com cláusula de seguro de carga R$ 2M',
    description: 'Solicitar emissão ao jurídico com minuta padrão.',
    status: 'TODO',
    dealId: closedDeal.id,
  });
  console.log(`✅ Tarefa criada: "${task1.title}" (Status: ${task1.status})`);

  const task2 = await user.mutate('tasks.create', {
    title: 'Agendar inspeção técnica da frota em Louveira',
    description: 'Verificar condições dos implementos frigoríficos.',
    status: 'TODO',
    dealId: closedDeal.id,
  });
  console.log(`✅ Tarefa criada: "${task2.title}" (Status: ${task2.status})`);

  const tasksList = await user.query('tasks.list');
  console.log(`✅ Tarefas listadas: ${tasksList.length} tarefas pendentes.`);

  // Concluir a tarefa 1
  const completedTask = await user.mutate('tasks.update', {
    id: task1.id,
    data: { status: 'DONE' },
  });
  console.log(`✅ Tarefa concluída: "${completedTask.title}" -> Status: ${completedTask.status}`);

  // -------------------------------------------------------------------------
  // FASE 9: ATENDIMENTO OMNICHANNEL & CAIXA DE ENTRADA (INBOX)
  // -------------------------------------------------------------------------
  console.log('\n💬 FASE 9: Simulação de Atendimento Omnichannel (Inbox)...');
  
  // Inserir uma conversa e mensagem de cliente simulando canal WhatsApp
  const pgClient = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/flowforge',
  });
  await pgClient.connect();

  const convRes = await pgClient.query(`
    INSERT INTO "Conversation" (id, "tenantId", "customerNumber", "subject", status, "lastMessageAt", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), $1, '+5511987654321', 'Carlos Mendes (Varejo Express)', 'OPEN', NOW(), NOW(), NOW())
    RETURNING id, "subject";
  `, [user.tenantId]);
  const conversationId = convRes.rows[0].id;

  await pgClient.query(`
    INSERT INTO "Message" (id, "conversationId", "tenantId", sender, content, "createdAt")
    VALUES (gen_random_uuid(), $1, $2, 'VISITOR', 'Boa tarde Mariana! Recebemos a minuta do contrato e aprovamos as tarifas. Como procedemos com a assinatura?', NOW());
  `, [conversationId, user.tenantId]);
  await pgClient.end();

  console.log(`✅ Mensagem recebida do cliente no Inbox! Conversa ID: ${conversationId}`);

  // Usuária consulta o Inbox
  const inboxConversations = await user.query('inbox.list', { page: 1, pageSize: 10 });
  console.log(`✅ Caixa de Entrada consultada: ${inboxConversations.conversations.length} conversas abertas.`);

  // Usuária responde ao cliente
  console.log('Enviando resposta ao cliente pelo Inbox...');
  await user.mutate('inbox.sendMessage', {
    conversationId,
    content: 'Perfeito Carlos! Acabei de enviar o link para assinatura via Docusign. Nossa equipe operacional já está alocando as 15 carretas.',
  });
  console.log(`✅ Resposta enviada com sucesso ao cliente!`);

  // Encerrar o atendimento com sucesso
  await user.mutate('inbox.close', { conversationId });
  console.log(`✅ Atendimento finalizado e marcado como encerrado.`);

  // -------------------------------------------------------------------------
  // FASE 10: CONFIGURAÇÕES OPERACIONAIS (CUSTOM FIELDS & AUTOMAÇÕES)
  // -------------------------------------------------------------------------
  console.log('\n⚙️ FASE 10: Campos Customizados e Automações...');
  
  // Criar campo customizado
  const customField = await user.mutate('customFields.createDefinition', {
    name: 'Tipo de Veículo',
    label: 'Tipo de Veículo Requerido',
    entityType: 'DEAL',
    type: 'SELECT',
    options: ['Carreta Graneleira', 'Sider 28 Paletes', 'VUC Refrigerado', 'Bitrem'],
    required: false,
    order: 0,
  });
  console.log(`✅ Campo customizado criado: "${customField.label}" (Tipo: ${customField.type})`);

  // Definir valor do campo customizado no Deal
  await user.mutate('customFields.setFieldValue', {
    customFieldDefinitionId: customField.id,
    entityId: closedDeal.id,
    entityType: 'DEAL',
    value: 'Sider 28 Paletes',
  });
  console.log(`✅ Valor do campo customizado registrado no Deal: "Sider 28 Paletes"`);

  // Criar automação de CRM
  const automation = await user.mutate('automations.create', {
    name: 'Alerta de Contrato Ganho',
    description: 'Acionar notificação de boas-vindas ao fechar negócio',
    trigger: 'DEAL_STATUS_CHANGED',
    action: 'MOVE_TO_STAGE',
    actionData: { notifyTeam: true },
    enabled: true,
  });
  console.log(`✅ Regra de automação cadastrada: "${automation.name}"`);

  // -------------------------------------------------------------------------
  // FASE 11: DASHBOARD & ANALYTICS
  // -------------------------------------------------------------------------
  console.log('\n📊 FASE 11: Validação do Dashboard e Métricas da Organização...');
  const metrics = await user.query('dashboard.getMetrics');
  console.log('✅ Métricas consolidadas do Dashboard:');
  console.log(`   Total de Leads: ${metrics.leads?.total ?? 0}`);
  console.log(`   Negócios Ganho: ${metrics.deals?.won ?? 0}`);
  console.log(`   Negócios Abertos: ${metrics.deals?.open ?? 0}`);
  console.log(`   Valor Ganho: R$ ${(metrics.deals?.wonValue ?? 0).toLocaleString('pt-BR')}`);
  console.log(`   Tarefas Concluídas: ${metrics.tasks?.completed ?? 0}`);

  // -------------------------------------------------------------------------
  // FASE 12: AUDITORIA DE ISOLAMENTO MULTI-TENANT
  // -------------------------------------------------------------------------
  console.log('\n🛡️ FASE 12: Auditoria de Isolamento Multi-Tenant...');
  
  // O root acessa o Default Tenant
  const defaultCompanies = await root.query('companies.list');
  const hasInovaLogCompany = defaultCompanies.some((c: any) => c.name.includes('Varejo Express') || c.name.includes('AgroBrasil'));
  if (hasInovaLogCompany) {
    throw new Error('❌ VAZAMENTO DE DADOS DETECTADO: Tenant Default enxerga empresas da InovaLog!');
  }
  console.log(`✅ Auditoria de Empresas: 0 empresas da InovaLog vazaram para o tenant Default.`);

  const defaultDeals = await root.query('deals.filter', { limit: 100 });
  const hasInovaLogDeal = defaultDeals.data.some((d: any) => d.title.includes('Malha Sudeste') || d.title.includes('Safra 2026'));
  if (hasInovaLogDeal) {
    throw new Error('❌ VAZAMENTO DE DADOS DETECTADO: Tenant Default enxerga oportunidades da InovaLog!');
  }
  console.log(`✅ Auditoria de Deals: 0 oportunidades da InovaLog vazaram para o tenant Default.`);

  console.log('\n=============================================================');
  console.log('🎉 SIMULAÇÃO CONCLUÍDA COM 100% DE SUCESSO!');
  console.log('Todos os fluxos de trabalho de um usuário comum foram executados,');
  console.log('validados e auditados com isolamento multi-tenant garantido.');
  console.log('=============================================================\n');
}

runSimulation().catch((err) => {
  console.error('\n❌ ERRO NA SIMULAÇÃO:', err);
  process.exit(1);
});
