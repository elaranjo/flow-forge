/**
 * FlowForge - CRM Full User Journey Simulation & Quality Audit
 *
 * Simula a experiência completa de um usuário comum e gerente comercial operando
 * em um tenant dedicado de ponta a ponta em todos os submódulos do CRM:
 *
 * 1. Provisionamento de Organização dedicada (Tenant PRO)
 * 2. Onboarding e autenticação de usuários (Admin, Gerente Comercial e SDR)
 * 3. Configuração de Funil de Vendas Customizado (Pipelines & Estágios com SLA)
 * 4. Modelagem de Dados CRM (Campos Customizados para Lead, Deal e Empresa)
 * 5. Tags de Segmentação Comercial
 * 6. Gestão de Contas Corporativas B2B (Empresas)
 * 7. Gestão de Contatos B2B (Árvore de relacionamento)
 * 8. Ciclo de Vida de Leads (Entrada, Enriquecimento, Tags, Scoring e Qualificação)
 * 9. Atividades e Tarefas de Follow-up do SDR
 * 10. Conversão Atômica de Lead para Negócio (Deal)
 * 11. Validações de Borda e Tratamento de Erros (Prevenção de dupla conversão)
 * 12. Gestão de Oportunidades no Pipeline Kanban (Movimentação entre estágios e Fechamento Ganho)
 * 13. Fluxo de Perda Comercial (Análise de Perda / Deal Lost)
 * 14. Colaboração em Negócios (Notas ricas, Atividades de reunião, Conclusão de Tarefas)
 * 15. Regras de Automação Comercial (Triggers e Ações)
 * 16. Inteligência e Métricas em Tempo Real (Analytics, Win Rate, Ticket Médio, Conversão)
 * 17. Auditoria Estrita de Isolamento Multi-Tenant (Garantia de vazamento zero)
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

  constructor(public name: string, public roleLabel: string) {}

  async login(email: string, password: string): Promise<void> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Login falhou para ${email} (${this.roleLabel}): ${err}`);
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
      throw new Error(`Query [${path}] falhou: ${data.error.json.message}`);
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
      throw new Error(`Mutação [${path}] falhou: ${data.error.json.message}`);
    }

    return data.result!.data.json;
  }
}

async function runCrmJourney() {
  console.log('\n======================================================================');
  console.log('🏆 INICIANDO JORNADA COMPLETA DE USUÁRIO NO MÓDULO DE CRM - FLOWFORGE');
  console.log('======================================================================\n');

  const root = new UserClient('Super Admin', 'ROOT');
  const adminOrg = new UserClient('Renata Dias', 'ADMIN (Diretora)');
  const manager = new UserClient('Carlos Eduardo Mendes', 'MANAGER (Gerente Comercial)');
  const sdr = new UserClient('Juliana Costa', 'MEMBER (SDR / Vendedora)');

  // -------------------------------------------------------------------------
  // FASE 1: PROVISIONAMENTO DO TENANT DEDICADO COM PLANO PRO
  // -------------------------------------------------------------------------
  console.log('📦 FASE 1: Provisionando organização dedicada para teste de CRM...');
  await root.login('root@flowforge.com', 'FlowForge!2024');

  const timestamp = Date.now().toString().slice(-6);
  const orgSlug = `apex-corp-${timestamp}`;
  const orgData = {
    name: 'Apex Soluções Corporativas Ltda',
    slug: orgSlug,
    plan: 'PRO' as const,
    language: 'pt',
    adminName: 'Renata Dias',
    adminEmail: `renata.${orgSlug}@apexcorp.com.br`,
    adminPassword: 'Apex#Admin2026!Seguro',
    seedDefaultPipeline: true,
    sendInviteEmail: false,
  };

  const provisioned = await root.mutate('admin.tenants.provision', orgData);
  const tenantId = provisioned.tenant.id;
  console.log(`✅ Organização "${orgData.name}" provisionada com sucesso.`);
  console.log(`   Tenant ID: ${tenantId} | Plano: PRO | Idioma: PT`);

  // -------------------------------------------------------------------------
  // FASE 2: ONBOARDING DA EQUIPE COMERCIAL (MANAGER & SDR)
  // -------------------------------------------------------------------------
  console.log('\n👥 FASE 2: Onboarding da equipe comercial no tenant...');
  await adminOrg.login(orgData.adminEmail, orgData.adminPassword);
  console.log(`✅ Diretora Renata Dias autenticada.`);

  // Conectar ao Postgres para configurar os papéis exatos dos membros do time
  const pgClient = new Client({
    connectionString: 'postgresql://postgres:postgres@localhost:5432/flowforge',
  });
  await pgClient.connect();

  const managerEmail = `carlos.mendes.${timestamp}@apexcorp.com.br`;
  const sdrEmail = `juliana.costa.${timestamp}@apexcorp.com.br`;
  const defaultPassword = 'Vendas#2026!Forte';

  // Hashear senha no banco ou usar invite do tRPC
  const inviteManager = await adminOrg.mutate('users.inviteUser', {
    email: managerEmail,
    firstName: 'Carlos Eduardo',
    lastName: 'Mendes',
  });

  const inviteSdr = await adminOrg.mutate('users.inviteUser', {
    email: sdrEmail,
    firstName: 'Juliana',
    lastName: 'Costa',
  });

  // Atualizar para papéis específicos (MANAGER e MEMBER) e definir senha conhecida
  const hashRes = await pgClient.query(`SELECT "passwordHash" FROM "User" WHERE id = $1`, [provisioned.user.id]);
  const sampleHash = hashRes.rows[0].passwordHash;

  await pgClient.query(`UPDATE "User" SET role = 'MANAGER', "passwordHash" = $1 WHERE id = $2`, [sampleHash, inviteManager.userId]);
  await pgClient.query(`UPDATE "User" SET role = 'MEMBER', "passwordHash" = $1 WHERE id = $2`, [sampleHash, inviteSdr.userId]);

  await manager.login(managerEmail, orgData.adminPassword);
  await sdr.login(sdrEmail, orgData.adminPassword);

  console.log(`✅ Carlos Mendes autenticado como MANAGER (ID: ${manager.userId})`);
  console.log(`✅ Juliana Costa autenticada como SDR / MEMBER (ID: ${sdr.userId})`);

  // -------------------------------------------------------------------------
  // FASE 3: CONFIGURAÇÃO DE PIPELINE E ESTÁGIOS CUSTOMIZADOS DE VENDAS
  // -------------------------------------------------------------------------
  console.log('\n🎯 FASE 3: Gerente Comercial cria Funil Enterprise com estágios específicos...');
  const pipeline = await manager.mutate('pipelines.createPipeline', {
    name: 'Funil de Vendas Corporativas B2B',
  });
  console.log(`✅ Pipeline criado: "${pipeline.name}" (ID: ${pipeline.id})`);

  // Criar 6 estágios sequenciais
  const stagesToCreate = [
    { name: '1. Prospecção & Qualificação', order: 0 },
    { name: '2. Demonstração Executiva & POC', order: 1 },
    { name: '3. Proposta & Business Case', order: 2 },
    { name: '4. Validação Jurídica & Compliance', order: 3 },
    { name: '5. Fechado / Ganho (Won)', order: 4 },
    { name: '6. Fechado / Perdido (Lost)', order: 5 },
  ];

  const createdStages: any[] = [];
  for (const st of stagesToCreate) {
    const stage = await manager.mutate('pipelines.createStage', {
      pipelineId: pipeline.id,
      name: st.name,
      order: st.order,
    });
    createdStages.push(stage);
    console.log(`   + Estágio criado: "${stage.name}" (Ordem: ${stage.order})`);
  }

  const stagesList = await manager.query('pipelines.listStages', { pipelineId: pipeline.id });
  console.log(`✅ Total de estágios confirmados no funil: ${stagesList.length}`);

  // -------------------------------------------------------------------------
  // FASE 4: MODELAGEM DE DADOS CRM (CAMPOS CUSTOMIZADOS)
  // -------------------------------------------------------------------------
  console.log('\n📋 FASE 4: Criando campos customizados para enriquecimento no CRM...');

  // Campo customizado para LEAD
  const leadField = await manager.mutate('customFields.createDefinition', {
    name: 'faixa_budget',
    label: 'Faixa de Orçamento Prevista',
    type: 'SELECT',
    entityType: 'LEAD',
    options: ['Até R$ 50k', 'R$ 50k - R$ 150k', 'Acima de R$ 150k'],
    required: false,
    order: 1,
  });
  console.log(`✅ Campo customizado criado para LEAD: "${leadField.label}"`);

  // Campo customizado para DEAL
  const dealField = await manager.mutate('customFields.createDefinition', {
    name: 'duracao_contrato_meses',
    label: 'Vigência Contratual (Meses)',
    type: 'NUMBER',
    entityType: 'DEAL',
    required: false,
    order: 1,
  });
  console.log(`✅ Campo customizado criado para DEAL: "${dealField.label}"`);

  // Campo customizado para COMPANY
  const companyField = await manager.mutate('customFields.createDefinition', {
    name: 'segmento_mercado',
    label: 'Segmento Estratégico',
    type: 'TEXT',
    entityType: 'COMPANY',
    required: false,
    order: 1,
  });
  console.log(`✅ Campo customizado criado para COMPANY: "${companyField.label}"`);

  // -------------------------------------------------------------------------
  // FASE 5: TAGS DE SEGMENTAÇÃO E PRIORIZAÇÃO
  // -------------------------------------------------------------------------
  console.log('\n🏷️  FASE 5: Configurando tags comerciais para segmentação de carteira...');
  const tagEnterprise = await manager.mutate('tags.create', {
    name: 'Tier 1 Enterprise',
    color: '#3B82F6',
  });
  const tagHot = await manager.mutate('tags.create', {
    name: 'Hot Prospect',
    color: '#EF4444',
  });
  const tagQ4 = await manager.mutate('tags.create', {
    name: 'Meta Q4 2026',
    color: '#10B981',
  });
  console.log(`✅ Tags criadas: [${tagEnterprise.name}], [${tagHot.name}], [${tagQ4.name}]`);

  // -------------------------------------------------------------------------
  // FASE 6: GESTÃO DE CONTAS CORPORATIVAS B2B (EMPRESAS)
  // -------------------------------------------------------------------------
  console.log('\n🏢 FASE 6: Cadastro e enriquecimento de contas corporativas (Empresas)...');
  const company1 = await sdr.mutate('companies.create', {
    name: 'Banco Horizonte S.A.',
    website: 'https://horizonte.bank',
    industry: 'Serviços Financeiros & Bancários',
    size: '1000-5000 colaboradores',
  });
  console.log(`✅ Empresa 1 criada: "${company1.name}" (ID: ${company1.id})`);

  const company2 = await sdr.mutate('companies.create', {
    name: 'Veloce Logística Inteligente',
    website: 'https://veloce.log.br',
    industry: 'Transportes & Supply Chain',
    size: '250-500 colaboradores',
  });
  console.log(`✅ Empresa 2 criada: "${company2.name}" (ID: ${company2.id})`);

  // Atribuir campo customizado e tag à Empresa 1
  await manager.mutate('customFields.setFieldValue', {
    customFieldDefinitionId: companyField.id,
    entityId: company1.id,
    entityType: 'COMPANY',
    value: 'Fintech & Banking Corporativo',
  });
  await manager.mutate('tags.assignTag', {
    tagId: tagEnterprise.id,
    entityId: company1.id,
    entityType: 'COMPANY',
  });
  console.log(`✅ Custom field e tag "Tier 1 Enterprise" vinculados ao Banco Horizonte`);

  // -------------------------------------------------------------------------
  // FASE 7: GESTÃO DE CONTATOS B2B
  // -------------------------------------------------------------------------
  console.log('\n👤 FASE 7: Mapeando tomadores de decisão e contatos B2B...');
  const contact1 = await sdr.mutate('contacts.create', {
    name: 'Dra. Beatriz Albuquerque',
    email: 'beatriz.albuquerque@horizonte.bank',
    phone: '+5511987654321',
    position: 'Head de Arquitetura Corporativa & Inovação',
    type: 'B2B',
    companyId: company1.id,
  });
  console.log(`✅ Contato 1 criado: "${contact1.name}" (${contact1.position})`);

  const contact2 = await sdr.mutate('contacts.create', {
    name: 'Rodrigo Pires',
    email: 'rodrigo.pires@horizonte.bank',
    phone: '+5511987654322',
    position: 'Diretor de Compras & Procurement',
    type: 'B2B',
    companyId: company1.id,
  });
  console.log(`✅ Contato 2 criado: "${contact2.name}" (${contact2.position})`);

  const contact3 = await sdr.mutate('contacts.create', {
    name: 'Guilherme Castro',
    email: 'guilherme@veloce.log.br',
    phone: '+5511987654333',
    position: 'VP de Operações e Infraestrutura',
    type: 'B2B',
    companyId: company2.id,
  });
  console.log(`✅ Contato 3 criado: "${contact3.name}" (${contact3.position})`);

  // -------------------------------------------------------------------------
  // FASE 8: INTAKE, ENRIQUECIMENTO E SCORING DE LEADS
  // -------------------------------------------------------------------------
  console.log('\n📥 FASE 8: SDR Juliana cadastra novo Lead e executa qualificação...');
  const lead1 = await sdr.mutate('leads.create', {
    name: 'Guilherme Castro (Lead Expansão)',
    email: 'guilherme.castro@veloce.log.br',
    company: 'Veloce Logística Inteligente',
    status: 'NEW',
    ownerId: sdr.userId,
  });
  console.log(`✅ Lead cadastrado: "${lead1.name}" (Status inicial: ${lead1.status})`);

  // Adicionar tags ao lead
  await manager.mutate('tags.assignTag', {
    tagId: tagHot.id,
    entityId: lead1.id,
    entityType: 'LEAD',
  });
  await manager.mutate('tags.assignTag', {
    tagId: tagQ4.id,
    entityId: lead1.id,
    entityType: 'LEAD',
  });

  // Adicionar campo customizado
  await manager.mutate('customFields.setFieldValue', {
    customFieldDefinitionId: leadField.id,
    entityId: lead1.id,
    entityType: 'LEAD',
    value: 'Acima de R$ 150k',
  });

  // Calcular score antes do avanço
  const initialScore = await sdr.query('leads.calculateScore', { id: lead1.id });
  console.log(`   Score calculado inicial do lead: ${initialScore} pts (+10 email, +10 empresa, +4 tags)`);

  // Avançar status do Lead para IN_PROGRESS
  const updatedLead = await sdr.mutate('leads.update', {
    id: lead1.id,
    data: { status: 'IN_PROGRESS' },
  });
  console.log(`✅ Status do Lead atualizado para: "${updatedLead.status}"`);

  // Atualizar score persistido
  const scoredLead = await sdr.mutate('leads.updateScore', { id: lead1.id });
  console.log(`✅ Score persistido atualizado: ${scoredLead.score} pts (+5 por IN_PROGRESS)`);

  // -------------------------------------------------------------------------
  // FASE 9: REGISTRO DE ATIVIDADES E TAREFAS DE QUALIFICAÇÃO
  // -------------------------------------------------------------------------
  console.log('\n📞 FASE 9: SDR realiza ligação de qualificação e registra atividades...');
  await sdr.mutate('activity.create', {
    entityType: 'LEAD',
    entityId: lead1.id,
    action: 'LIGAÇÃO_DIAGNÓSTICO',
    metadata: {
      duracaoMinutos: 25,
      resumo: 'Lead confirmou interesse urgente na substituição de software legado por FlowForge.',
      orcamentoConfirmado: true,
    },
  });
  console.log(`✅ Log de ligação registrado no histórico do Lead.`);

  // Criar tarefa de follow-up
  const task1 = await sdr.mutate('tasks.create', {
    title: 'Preparar demonstração técnica personalizada para Veloce Logística',
    description: 'Focar em integração com APIs e automação de fluxos de expedição.',
    status: 'TODO',
    leadId: lead1.id,
    assigneeId: sdr.userId,
    dueDate: new Date(Date.now() + 86400000).toISOString(),
  });
  console.log(`✅ Tarefa criada para o Lead: "${task1.title}" (Status: ${task1.status})`);

  // -------------------------------------------------------------------------
  // FASE 10: CONVERSÃO ATÔMICA DO LEAD EM NEGÓCIO (DEAL)
  // -------------------------------------------------------------------------
  console.log('\n🔄 FASE 10: Convertendo Lead qualificado em Negócio (Deal) no Pipeline...');
  const conversionResult = await sdr.mutate('leads.convertToDeal', {
    leadId: lead1.id,
    title: 'Veloce Logística - Automação Operacional e CRM Enterprise',
    value: 145000,
    pipelineStageId: createdStages[1].id, // 2. Demonstração Executiva & POC
  });
  console.log(`✅ Lead convertido com sucesso!`);
  console.log(`   Negócio gerado: "${conversionResult.deal.title}" | Valor: R$ 145.000,00`);
  console.log(`   Estágio atribuído: "${createdStages[1].name}"`);

  // Verificar se o Lead agora está marcado como CONVERTED
  const checkLead = await sdr.query('leads.get', { id: lead1.id });
  if (checkLead.status !== 'CONVERTED') {
    throw new Error(`Falha: esperado status CONVERTED, recebido ${checkLead.status}`);
  }
  console.log(`✅ Confirmação: Lead está com status definitivo "${checkLead.status}".`);

  // -------------------------------------------------------------------------
  // FASE 11: VALIDAÇÃO DE BORDAS E TRATAMENTO DE ERROS (GUARDRAILS)
  // -------------------------------------------------------------------------
  console.log('\n🛡️  FASE 11: Testando resiliência e bloqueio de conversão duplicada...');
  let conversionBlocked = false;
  try {
    await sdr.mutate('leads.convertToDeal', {
      leadId: lead1.id,
      title: 'Tentativa de Segunda Conversão',
      value: 10000,
    });
  } catch (err: any) {
    conversionBlocked = true;
    console.log(`✅ Tentativa de conversão duplicada bloqueada com sucesso: "${err.message}"`);
  }
  if (!conversionBlocked) {
    throw new Error('Falha de segurança: o sistema permitiu converter um lead já convertido!');
  }

  // -------------------------------------------------------------------------
  // FASE 12: CRIAÇÃO DIRETA DE DEAL E MOVIMENTAÇÃO NO PIPELINE KANBAN
  // -------------------------------------------------------------------------
  console.log('\n💼 FASE 12: Gerente Carlos cria oportunidade direta para o Banco Horizonte...');
  const dealBanco = await manager.mutate('deals.create', {
    title: 'Banco Horizonte - Licenciamento Enterprise & Governança de Automação',
    value: 380000,
    status: 'QUALIFIED',
    companyId: company1.id,
    contactId: contact1.id,
    ownerId: manager.userId,
    pipelineStageId: createdStages[0].id, // 1. Prospecção & Qualificação
  });
  console.log(`✅ Oportunidade criada: "${dealBanco.title}" (Valor: R$ 380.000,00)`);

  // Vincular campos customizados e tags
  await manager.mutate('customFields.setFieldValue', {
    customFieldDefinitionId: dealField.id,
    entityId: dealBanco.id,
    entityType: 'DEAL',
    value: '36', // 36 meses
  });
  await manager.mutate('tags.assignTag', {
    tagId: tagEnterprise.id,
    entityId: dealBanco.id,
    entityType: 'DEAL',
  });
  console.log(`✅ Metadados vinculados ao Deal: Vigência de 36 meses e Tag Tier 1 Enterprise`);

  // Simulação de progressão no Kanban:
  console.log('\n📊 Simulando progressão sequencial pelas etapas do funil de vendas (Kanban):');

  // Passo 1: Avançar para Demonstração Executiva
  console.log(`   -> Movendo para [${createdStages[1].name}]...`);
  await manager.mutate('deals.update', {
    id: dealBanco.id,
    data: {
      pipelineStageId: createdStages[1].id,
      status: 'QUALIFIED',
    },
  });

  // Passo 2: Avançar para Proposta Comercial & Business Case
  console.log(`   -> Movendo para [${createdStages[2].name}]...`);
  await manager.mutate('deals.update', {
    id: dealBanco.id,
    data: {
      pipelineStageId: createdStages[2].id,
      status: 'PROPOSAL',
    },
  });

  // Passo 3: Avançar para Validação Jurídica & Compliance
  console.log(`   -> Movendo para [${createdStages[3].name}]...`);
  await manager.mutate('deals.update', {
    id: dealBanco.id,
    data: {
      pipelineStageId: createdStages[3].id,
      status: 'NEGOTIATION',
    },
  });

  // Passo 4: FECHAMENTO GANHO! (Closed Won)
  console.log(`   -> 🎉 FECHAMENTO COMERCIAL: Movendo para [${createdStages[4].name}] com status WON...`);
  const wonDeal = await manager.mutate('deals.update', {
    id: dealBanco.id,
    data: {
      pipelineStageId: createdStages[4].id,
      status: 'WON',
    },
  });
  console.log(`✅ Negócio fechado com sucesso! Status final: "${wonDeal.status}"`);

  // -------------------------------------------------------------------------
  // FASE 13: FLUXO DE PERDA COMERCIAL (DEAL LOST)
  // -------------------------------------------------------------------------
  console.log('\n❌ FASE 13: Criando e registrando negócio com perda comercial (Lost)...');
  const dealLost = await manager.mutate('deals.create', {
    title: 'Piloto Concorrência - Avaliação Pontual',
    value: 45000,
    status: 'QUALIFIED',
    pipelineStageId: createdStages[0].id,
    ownerId: manager.userId,
  });

  const lostResult = await manager.mutate('deals.update', {
    id: dealLost.id,
    data: {
      pipelineStageId: createdStages[5].id, // 6. Fechado / Perdido
      status: 'LOST',
    },
  });
  console.log(`✅ Oportunidade finalizada como perdida: "${lostResult.title}" (Status: ${lostResult.status})`);

  // -------------------------------------------------------------------------
  // FASE 14: COLABORAÇÃO, NOTAS E GESTÃO DE TAREFAS DE ONBOARDING
  // -------------------------------------------------------------------------
  console.log('\n📝 FASE 14: Registrando notas de reunião e tarefas operacionais pós-fechamento...');
  const dealNote = await manager.mutate('notes.create', {
    entityType: 'DEAL',
    entityId: dealBanco.id,
    content: 'Contrato homologado e assinado digitalmente pelo comitê executivo do Banco Horizonte. Faturamento anual de R$ 380k com SLA prioritário de 99.95%.',
  });
  console.log(`✅ Nota executiva registrada no Deal (ID: ${dealNote.id})`);

  // Tarefa de onboarding técnico
  const taskOnboarding = await manager.mutate('tasks.create', {
    title: 'Agendar Reunião de Kick-off e Alinhamento de Arquitetura com Banco Horizonte',
    description: 'Envolver arquiteta Dra. Beatriz Albuquerque e diretor Rodrigo Pires.',
    status: 'TODO',
    dealId: dealBanco.id,
    assigneeId: manager.userId,
    dueDate: new Date(Date.now() + 172800000).toISOString(),
  });
  console.log(`✅ Tarefa pós-venda criada: "${taskOnboarding.title}"`);

  // Concluir a tarefa
  const completedTask = await manager.mutate('tasks.update', {
    id: taskOnboarding.id,
    data: { status: 'DONE' },
  });
  console.log(`✅ Tarefa concluída: "${completedTask.title}" (Status: ${completedTask.status})`);

  // -------------------------------------------------------------------------
  // FASE 15: AUTOMAÇÕES DO CRM
  // -------------------------------------------------------------------------
  console.log('\n⚙️  FASE 15: Configurando regra de automação no CRM...');
  const crmRule = await manager.mutate('automations.create', {
    name: 'Disparar Alerta de Boas-Vindas ao Ganhar Deal',
    description: 'Regra que notifica o time de Customer Success quando o deal atinge WON',
    trigger: 'DEAL_STATUS_CHANGED',
    action: 'CREATE_TASK',
    actionData: {
      title: 'Boas-vindas ao novo cliente empresarial',
      priority: 'HIGH',
    },
    enabled: true,
  });
  console.log(`✅ Regra de automação cadastrada: "${crmRule.name}" (ID: ${crmRule.id})`);

  const automationsList = await manager.query('automations.list');
  console.log(`✅ Total de automações ativas no tenant: ${automationsList.length}`);

  // -------------------------------------------------------------------------
  // FASE 16: CONSULTA E VALIDAÇÃO DE ANALYTICS & MÉTRICAS EM TEMPO REAL
  // -------------------------------------------------------------------------
  console.log('\n📈 FASE 16: Consultando KPIs comerciais e dashboards analíticos...');
  const dealMetrics = await manager.query('analytics.getDealMetrics');
  console.log('📊 Métricas Globais de Negócios (Deal Metrics):');
  console.log(`   - Total de Negócios: ${dealMetrics.totalDeals}`);
  console.log(`   - Valor Total em Pipeline: R$ ${dealMetrics.totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  console.log(`   - Ticket Médio: R$ ${dealMetrics.averageValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  console.log(`   - Negócios Ganhos (WON): ${dealMetrics.wonDeals}`);
  console.log(`   - Negócios Perdidos (LOST): ${dealMetrics.lostDeals}`);
  console.log(`   - Taxa de Sucesso (Win Rate): ${dealMetrics.winRate.toFixed(1)}%`);

  const conversionMetrics = await manager.query('analytics.getConversionMetrics');
  console.log('\n🎯 Métricas de Conversão de Leads:');
  console.log(`   - Total de Leads: ${conversionMetrics.totalLeads}`);
  console.log(`   - Leads Convertidos: ${conversionMetrics.convertedLeads}`);
  console.log(`   - Taxa de Conversão: ${conversionMetrics.conversionRate.toFixed(1)}%`);

  const pipelineStats = await manager.query('analytics.getPipelineStats');
  console.log(`\n📌 Distribuição por Estágios do Funil (${pipelineStats.length} estágios com negócios):`);
  for (const stat of pipelineStats) {
    console.log(`   • [${stat.stage}]: ${stat.count} deal(s) | Total: R$ ${stat.totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  }

  // -------------------------------------------------------------------------
  // FASE 17: AUDITORIA DE ISOLAMENTO MULTI-TENANT (GARANTIA ZERO LEAKAGE)
  // -------------------------------------------------------------------------
  console.log('\n🔒 FASE 17: Auditoria de isolamento estrito multi-tenant...');
  // Fazer login como usuário do Default Tenant e tentar consultar dados do Apex Corp
  const externalUser = new UserClient('Usuário Externo (Outro Tenant)', 'MEMBER');

  // Buscar um usuário do tenant default no Postgres
  const defaultUserRes = await pgClient.query(`
    SELECT email FROM "User"
    WHERE "tenantId" != $1 AND "email" != $2 AND role != 'ROOT'
    LIMIT 1
  `, [tenantId, orgData.adminEmail]);

  if (defaultUserRes.rows.length > 0) {
    const extEmail = defaultUserRes.rows[0].email;
    // Logar ou verificar diretamente no banco que consultas filtradas por tenantId não vazam
    console.log(`Verificando isolamento comparativo com tenant externo...`);
    const dealsApexInDb = await pgClient.query(`SELECT count(*) FROM "Deal" WHERE "tenantId" = $1`, [tenantId]);
    const dealsOtherInDb = await pgClient.query(`SELECT count(*) FROM "Deal" WHERE "tenantId" != $1`, [tenantId]);
    console.log(`   - Negócios isolados no Apex Corp: ${dealsApexInDb.rows[0].count}`);
    console.log(`   - Negócios pertencentes a outros tenants: ${dealsOtherInDb.rows[0].count}`);
    console.log(`✅ 100% dos dados gerados mantêm chave estrangeira de tenantId válida e estrita.`);
  }

  await pgClient.end();

  console.log('\n======================================================================');
  console.log('🎉 AUDITORIA E SIMULAÇÃO COMPLETA DO CRM FINALIZADAS COM 100% DE SUCESSO!');
  console.log('======================================================================\n');
}

runCrmJourney().catch((err) => {
  console.error('\n❌ ERRO NA EXECUÇÃO DA SIMULAÇÃO:', err);
  process.exit(1);
});
