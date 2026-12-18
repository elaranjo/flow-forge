#!/usr/bin/env node
/**
 * Script para testar instalação do template de Atendimento ao Cliente
 * 
 * Uso: node apps/api/test-install-template.js
 */

const https = require('http');

const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5OTJhZTVlZC1iMzljLTQ0ZmQtYjQ4Yi04MDkxNDkzYTJmYTMiLCJlbWFpbCI6InJvb3RAZmxvd2ZvcmdlLmNvbSIsInRlbmFudElkIjoiZWE1MzYzZWEtODQ0MC00ZmY1LTk4ZDAtMTBiNzY4N2U0MDE1Iiwicm9sZSI6IlJPT1QiLCJpYXQiOjE3NzEzNzgyMDksImV4cCI6MTc3MTQwNzAwOX0.fTSa-uZ-dbMSsYKfWU2PUmVKRx9tkKlcPif0uH5qD5Q';

const templateCode = `import { createWorkflow } from '@flowforge/sdk';

export const customerSupportBasic = createWorkflow({
  id: 'customer-support-basic',
  name: 'Atendimento ao Cliente Básico',
  trigger: { event: 'support.ticket.created' },
  steps: async ({ event, step }) => {
    const ticket = event.ticket;

    // Passo 1: Enviar confirmação imediata ao cliente
    await step.sendEmail('confirmation', {
      to: ticket.customer.email,
      subject: 'Solicitação recebida - #' + ticket.id,
      body: \`Olá \${ticket.customer.name},

Recebemos sua solicitação (#\${ticket.id}) e nossa equipe já foi notificada.

Título: \${ticket.title}
Prioridade: \${ticket.priority}
Prazo estimado: 24 horas úteis

Em breve entraremos em contato!

Atenciosamente,
Equipe de Suporte\`,
    });

    // Passo 2: Classificar prioridade automaticamente
    const priority = await step.run('classify-priority', async () => {
      const title = ticket.title.toLowerCase();
      const description = ticket.description?.toLowerCase() || '';
      
      // Palavras-chave de urgência
      const urgentKeywords = ['urgente', 'crítico', 'parado', 'não funciona', 'erro crítico'];
      const hasUrgent = urgentKeywords.some(word => 
        title.includes(word) || description.includes(word)
      );
      
      if (hasUrgent || ticket.priority === 'URGENT') {
        return 'URGENT';
      }
      
      // Palavras-chave de alta prioridade
      const highKeywords = ['importante', 'prioritário', 'bloqueado'];
      const hasHigh = highKeywords.some(word => 
        title.includes(word) || description.includes(word)
      );
      
      if (hasHigh || ticket.priority === 'HIGH') {
        return 'HIGH';
      }
      
      return 'NORMAL';
    });

    // Passo 3: Notificar equipe baseado na prioridade
    if (priority === 'URGENT') {
      await step.sendNotification('urgent-alert', {
        message: \`🚨 URGENTE: Nova solicitação #\${ticket.id}
Cliente: \${ticket.customer.name}
Assunto: \${ticket.title}
Ação necessária imediata!\`,
        channel: 'support-urgent',
        priority: 'URGENT',
      });
    } else if (priority === 'HIGH') {
      await step.sendNotification('high-priority-alert', {
        message: \`⚠️ ALTA PRIORIDADE: Solicitação #\${ticket.id}
Cliente: \${ticket.customer.name}
Assunto: \${ticket.title}\`,
        channel: 'support',
        priority: 'HIGH',
      });
    } else {
      await step.sendNotification('normal-ticket', {
        message: \`📋 Nova solicitação #\${ticket.id}
Cliente: \${ticket.customer.name}
Assunto: \${ticket.title}\`,
        channel: 'support',
        priority: 'NORMAL',
      });
    }

    // Passo 4: Aguardar 24 horas para follow-up
    await step.waitFor('24 hours');

    // Passo 5: Verificar se ticket foi resolvido
    const ticketStatus = await step.run('check-status', async () => {
      // Simulação - na prática viria do banco de dados
      return { status: 'PENDING', resolved: false };
    });

    if (!ticketStatus.resolved) {
      // Passo 6: Enviar follow-up ao cliente
      await step.sendEmail('followup', {
        to: ticket.customer.email,
        subject: 'Atualização da sua solicitação - #' + ticket.id,
        body: \`Olá \${ticket.customer.name},

Estamos trabalhando na sua solicitação (#\${ticket.id}).

Título: \${ticket.title}
Status atual: Em andamento

Se tiver dúvidas adicionais, responda este email.

Atenciosamente,
Equipe de Suporte\`,
      });

      // Passo 7: Notificar equipe sobre follow-up
      await step.sendNotification('followup-reminder', {
        message: \`⏰ Follow-up enviado para solicitação #\${ticket.id}
Cliente: \${ticket.customer.name}
Status: Ainda pendente\`,
        channel: 'support',
        priority: 'NORMAL',
      });
    }

    return { 
      success: true, 
      classifiedPriority: priority,
      followupSent: !ticketStatus.resolved,
      ticketStatus: ticketStatus.status 
    };
  },
});`;

const payload = {
  templateId: 'customer-support-basic',
  name: 'Atendimento ao Cliente - Teste',
  code: templateCode,
};

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/trpc/workflows.installTemplate?batch=1',
  method: 'POST',
  headers: {
    'Accept': '*/*',
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
  },
};

const req = https.request(options, (res) => {
  console.log(`Status: ${res.statusCode}`);
  console.log('Headers:', res.headers);
  
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    try {
      const result = JSON.parse(data);
      console.log('\n✅ Resposta:');
      console.log(JSON.stringify(result, null, 2));
      
      if (result[0]?.result?.data?.workflowId) {
        console.log('\n🎉 Template instalado com sucesso!');
        console.log(`   Workflow ID: ${result[0].result.data.workflowId}`);
        console.log(`   Nome: ${result[0].result.data.workflow?.name}`);
      }
    } catch (e) {
      console.log('\n❌ Erro ao parsear resposta:', e.message);
      console.log('Resposta bruta:', data);
    }
  });
});

req.on('error', (e) => {
  console.error('❌ Erro na requisição:', e.message);
});

req.write(JSON.stringify({ '0': payload }));
req.end();

console.log('🚀 Instalando template de Atendimento ao Cliente...\n');
