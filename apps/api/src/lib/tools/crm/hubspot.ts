import axios from 'axios';
import { z } from 'zod';
import { Logger } from '@nestjs/common';
import { BaseTool, toolRegistry } from '../base';

const hubspotLogger = new Logger('HubSpotTools');

// Interface para o cliente HubSpot
interface HubSpotClient {
  createContact(properties: any): Promise<any>;
  createDeal(properties: any): Promise<any>;
  searchContact(email: string): Promise<any>;
  addNote(contactId: string, note: string): Promise<any>;
}

// Cliente HubSpot real
class HubSpotAPIClient implements HubSpotClient {
  private apiKey: string;
  private baseUrl = 'https://api.hubapi.com';
  private readonly logger = new Logger(HubSpotAPIClient.name);

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async createContact(properties: any): Promise<any> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/crm/v3/objects/contacts`,
        {
          properties: {
            email: properties.email,
            firstname: properties.firstName || properties.name?.split(' ')[0],
            lastname: properties.lastName || properties.name?.split(' ').slice(1).join(' '),
            phone: properties.phone,
            company: properties.company,
            ...properties.additionalProperties,
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Contato criado com sucesso: ${response.data.id}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao criar contato: ${error.response?.data?.message || error.message}`);
      throw error;
    }
  }

  async createDeal(properties: any): Promise<any> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/crm/v3/objects/deals`,
        {
          properties: {
            dealname: properties.dealName,
            amount: properties.amount,
            dealstage: properties.stage || 'appointmentscheduled',
            hubspot_owner_id: properties.ownerId,
            ...properties.additionalProperties,
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Negócio criado com sucesso: ${response.data.id}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao criar negócio: ${error.response?.data?.message || error.message}`);
      throw error;
    }
  }

  async searchContact(email: string): Promise<any> {
    try {
      const response = await axios.get(
        `${this.baseUrl}/crm/v3/objects/contacts/search`,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          params: {
            filterGroups: JSON.stringify([
              {
                filters: [
                  {
                    propertyName: 'email',
                    operator: 'EQ',
                    value: email,
                  },
                ],
              },
            ]),
          },
        }
      );

      return response.data.results;
    } catch (error) {
      this.logger.error(`Erro ao pesquisar contato: ${error.response?.data?.message || error.message}`);
      throw error;
    }
  }

  async addNote(contactId: string, note: string): Promise<any> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/crm/v3/objects/notes`,
        {
          properties: {
            hs_note_body: note,
            hs_timestamp: new Date().toISOString(),
          },
          associations: [
            {
              types: [
                {
                  associationCategory: 'HUBSPOT_DEFINED',
                  associationTypeId: 174, // Contact to Note association
                },
              ],
              ids: [contactId],
            },
          ],
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Nota adicionada ao contato ${contactId}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao adicionar nota: ${error.response?.data?.message || error.message}`);
      throw error;
    }
  }
}

// Ferramenta para criar contato no HubSpot
export class HubSpotCreateContactTool extends BaseTool {
  name = 'hubspot_create_contact';
  description = 'Cria um novo contato no HubSpot CRM';
  
  parameters = z.object({
    email: z.string().email('Email inválido'),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    name: z.string().optional(),
    phone: z.string().optional(),
    company: z.string().optional(),
    additionalProperties: z.record(z.string(), z.string()).optional(),
  });

  private client: HubSpotAPIClient;

  constructor(apiKey: string) {
    super();
    this.client = new HubSpotAPIClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.createContact(params);
  }
}

// Ferramenta para criar negócio/no deal no HubSpot
export class HubSpotCreateDealTool extends BaseTool {
  name = 'hubspot_create_deal';
  description = 'Cria um novo negócio (deal) no HubSpot CRM';
  
  parameters = z.object({
    dealName: z.string(),
    amount: z.number().positive('Valor deve ser positivo'),
    stage: z.string().optional(),
    ownerId: z.string().optional(),
    additionalProperties: z.record(z.string(), z.string()).optional(),
  });

  private client: HubSpotAPIClient;

  constructor(apiKey: string) {
    super();
    this.client = new HubSpotAPIClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.createDeal(params);
  }
}

// Ferramenta para pesquisar contato no HubSpot
export class HubSpotSearchContactTool extends BaseTool {
  name = 'hubspot_search_contact';
  description = 'Pesquisa um contato no HubSpot CRM pelo email';
  
  parameters = z.object({
    email: z.string().email('Email inválido'),
  });

  private client: HubSpotAPIClient;

  constructor(apiKey: string) {
    super();
    this.client = new HubSpotAPIClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.searchContact(params.email);
  }
}

// Ferramenta para adicionar nota a um contato no HubSpot
export class HubSpotAddNoteTool extends BaseTool {
  name = 'hubspot_add_note';
  description = 'Adiciona uma nota ao perfil de um contato no HubSpot CRM';
  
  parameters = z.object({
    contactId: z.string(),
    note: z.string(),
  });

  private client: HubSpotAPIClient;

  constructor(apiKey: string) {
    super();
    this.client = new HubSpotAPIClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.addNote(params.contactId, params.note);
  }
}

// Função para inicializar e registrar as ferramentas do HubSpot
export function initializeHubSpotTools(apiKey: string): void {
  const createContactTool = new HubSpotCreateContactTool(apiKey);
  const createDealTool = new HubSpotCreateDealTool(apiKey);
  const searchContactTool = new HubSpotSearchContactTool(apiKey);
  const addNoteTool = new HubSpotAddNoteTool(apiKey);

  toolRegistry.register(createContactTool);
  toolRegistry.register(createDealTool);
  toolRegistry.register(searchContactTool);
  toolRegistry.register(addNoteTool);

  hubspotLogger.log('Ferramentas do HubSpot registradas com sucesso');
}
