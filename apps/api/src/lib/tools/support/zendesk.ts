import axios from 'axios';
import { z } from 'zod';
import { BaseTool, toolRegistry } from '../base';

// Interface para o cliente Zendesk
interface ZendeskClient {
  createTicket(subject: string, description: string, priority: string, requesterEmail: string, tags?: string[]): Promise<any>;
  escalateToAgent(ticketId: string, reason: string): Promise<any>;
  updateTicket(ticketId: string, updates: any): Promise<any>;
  searchTickets(query: string): Promise<any>;
}

// Cliente Zendesk
class ZendeskAPIClient implements ZendeskClient {
  private subdomain: string;
  private email: string;
  private token: string;
  private baseUrl: string;
  private readonly logger = new (require('@nestjs/common').Logger)(ZendeskAPIClient.name);

  constructor(subdomain: string, email: string, token: string) {
    this.subdomain = subdomain;
    this.email = email;
    this.token = token;
    this.baseUrl = `https://${subdomain}.zendesk.com/api/v2`;
  }

  async createTicket(subject: string, description: string, priority: string, requesterEmail: string, tags?: string[]): Promise<any> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/tickets.json`,
        {
          ticket: {
            subject,
            comment: { body: description },
            priority,
            requester: { email: requesterEmail },
            tags: tags || [],
          },
        },
        {
          auth: {
            username: `${this.email}/token`,
            password: this.token,
          },
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Ticket criado com sucesso: ${response.data.ticket.id}`);
      return response.data.ticket;
    } catch (error) {
      this.logger.error(`Erro ao criar ticket: ${error.response?.data?.error || error.message}`);
      throw error;
    }
  }

  async escalateToAgent(ticketId: string, reason: string): Promise<any> {
    try {
      // Adiciona uma nota ao ticket explicando a razão da escalação
      const noteResponse = await axios.put(
        `${this.baseUrl}/tickets/${ticketId}.json`,
        {
          ticket: {
            comment: {
              body: `ESCALAÇÃO: ${reason}`,
              public: false, // Nota interna
            },
            status: 'open',
            priority: 'high',
          },
        },
        {
          auth: {
            username: `${this.email}/token`,
            password: this.token,
          },
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Ticket ${ticketId} escalado com sucesso`);
      return noteResponse.data.ticket;
    } catch (error) {
      this.logger.error(`Erro ao escalar ticket ${ticketId}: ${error.response?.data?.error || error.message}`);
      throw error;
    }
  }

  async updateTicket(ticketId: string, updates: any): Promise<any> {
    try {
      const response = await axios.put(
        `${this.baseUrl}/tickets/${ticketId}.json`,
        {
          ticket: updates,
        },
        {
          auth: {
            username: `${this.email}/token`,
            password: this.token,
          },
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Ticket ${ticketId} atualizado com sucesso`);
      return response.data.ticket;
    } catch (error) {
      this.logger.error(`Erro ao atualizar ticket ${ticketId}: ${error.response?.data?.error || error.message}`);
      throw error;
    }
  }

  async searchTickets(query: string): Promise<any> {
    try {
      const response = await axios.get(
        `${this.baseUrl}/search.json`,
        {
          params: {
            query: query,
          },
          auth: {
            username: `${this.email}/token`,
            password: this.token,
          },
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      return response.data.results;
    } catch (error) {
      this.logger.error(`Erro ao pesquisar tickets: ${error.response?.data?.error || error.message}`);
      throw error;
    }
  }
}

// Ferramenta para criar ticket no Zendesk
export class ZendeskCreateTicketTool extends BaseTool {
  name = 'zendesk_create_ticket';
  description = 'Cria um novo ticket de suporte no Zendesk';
  
  parameters = z.object({
    subject: z.string().min(1).max(255, 'Assunto muito longo'),
    description: z.string().min(1).max(5000, 'Descrição muito longa'),
    priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
    requesterEmail: z.string().email('Email do solicitante inválido'),
    tags: z.array(z.string()).optional(),
  });

  private client: ZendeskAPIClient;

  constructor(subdomain: string, email: string, token: string) {
    super();
    this.client = new ZendeskAPIClient(subdomain, email, token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.createTicket(
      params.subject,
      params.description,
      params.priority,
      params.requesterEmail,
      params.tags
    );
  }
}

// Ferramenta para escalar ticket para agente humano
export class ZendeskEscalateToAgentTool extends BaseTool {
  name = 'zendesk_escalate_to_agent';
  description = 'Escala um ticket para um agente humano no Zendesk';
  
  parameters = z.object({
    ticketId: z.string().min(1, 'ID do ticket é obrigatório'),
    reason: z.string().min(1).max(1000, 'Motivo muito longo'),
  });

  private client: ZendeskAPIClient;

  constructor(subdomain: string, email: string, token: string) {
    super();
    this.client = new ZendeskAPIClient(subdomain, email, token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.escalateToAgent(params.ticketId, params.reason);
  }
}

// Ferramenta para atualizar ticket no Zendesk
export class ZendeskUpdateTicketTool extends BaseTool {
  name = 'zendesk_update_ticket';
  description = 'Atualiza as informações de um ticket no Zendesk';
  
  parameters = z.object({
    ticketId: z.string().min(1, 'ID do ticket é obrigatório'),
    updates: z.object({
      status: z.enum(['new', 'open', 'pending', 'hold', 'solved', 'closed']).optional(),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
      assigneeId: z.string().optional(),
      tags: z.array(z.string()).optional(),
      comment: z.string().optional(),
    }),
  });

  private client: ZendeskAPIClient;

  constructor(subdomain: string, email: string, token: string) {
    super();
    this.client = new ZendeskAPIClient(subdomain, email, token);
  }

  protected async run(params: any): Promise<any> {
    const updates: any = { ...params.updates };
    
    // Se houver comentário, adicionar como comentário público
    if (params.updates.comment) {
      updates.comment = { body: params.updates.comment };
      delete updates.comment; // Remover do objeto principal
    }
    
    return this.client.updateTicket(params.ticketId, updates);
  }
}

// Ferramenta para pesquisar tickets no Zendesk
export class ZendeskSearchTicketsTool extends BaseTool {
  name = 'zendesk_search_tickets';
  description = 'Pesquisa tickets no Zendesk usando uma consulta';
  
  parameters = z.object({
    query: z.string().min(1).max(500, 'Consulta muito longa'),
  });

  private client: ZendeskAPIClient;

  constructor(subdomain: string, email: string, token: string) {
    super();
    this.client = new ZendeskAPIClient(subdomain, email, token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.searchTickets(params.query);
  }
}

// Função para inicializar e registrar as ferramentas do Zendesk
export function initializeZendeskTools(subdomain: string, email: string, token: string): void {
  const createTicketTool = new ZendeskCreateTicketTool(subdomain, email, token);
  const escalateToAgentTool = new ZendeskEscalateToAgentTool(subdomain, email, token);
  const updateTicketTool = new ZendeskUpdateTicketTool(subdomain, email, token);
  const searchTicketsTool = new ZendeskSearchTicketsTool(subdomain, email, token);

  toolRegistry.register(createTicketTool);
  toolRegistry.register(escalateToAgentTool);
  toolRegistry.register(updateTicketTool);
  toolRegistry.register(searchTicketsTool);

  const logger = new (require('@nestjs/common').Logger)('ZendeskTools');
  logger.log('Ferramentas do Zendesk registradas com sucesso');
}