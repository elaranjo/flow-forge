import { z } from 'zod';
import { Logger } from '@nestjs/common';

// Interface base para todas as ferramentas
export interface Tool {
  name: string;
  description: string;
  parameters: z.ZodSchema<any>;
  execute(params: any): Promise<any>;
}

// Definição de ferramenta com validação de parâmetros
export interface ToolDefinition<TParams = any> {
  name: string;
  description: string;
  parameters: z.ZodSchema<TParams>;
  execute(params: TParams): Promise<any>;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function shouldRetry(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate = error as { status?: number; code?: string };
  return candidate.status === 429 || candidate.code === 'ECONNRESET';
}

// Classe base para implementação de ferramentas
export abstract class BaseTool<TParams = any> implements Tool {
  protected readonly logger = new Logger(this.constructor.name);

  abstract name: string;
  abstract description: string;
  abstract parameters: z.ZodSchema<TParams>;

  async execute(params: any): Promise<any> {
    try {
      // Validar parâmetros
      const validatedParams = this.parameters.parse(params);
      
      // Executar a lógica da ferramenta
      const result = await this.run(validatedParams);
      
      this.logger.log(`Ferramenta ${this.name} executada com sucesso`);
      return result;
    } catch (error) {
      this.logger.error(`Erro ao executar ferramenta ${this.name}: ${getErrorMessage(error)}`);
      
      // Retry lógic
      if (shouldRetry(error)) {
        return this.retryExecution(params);
      }
      
      throw error;
    }
  }

  // Método abstrato que deve ser implementado pelas subclasses
  protected abstract run(params: TParams): Promise<any>;

  // Lógica de retry padrão
  private async retryExecution(params: any, maxRetries: number = 3, delay: number = 1000): Promise<any> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        this.logger.log(`Tentativa ${attempt} para executar ferramenta ${this.name}`);
        return await this.run(params);
      } catch (error) {
        if (attempt === maxRetries) {
          this.logger.error(`Todas as tentativas falharam para ferramenta ${this.name}`);
          throw error;
        }
        
        this.logger.warn(`Tentativa ${attempt} falhou, tentando novamente em ${delay}ms`);
        await this.sleep(delay);
        delay *= 2; // Exponential backoff
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Registry para gerenciar ferramentas
export class ToolRegistry {
  private tools: Map<string, Tool> = new Map();
  private readonly logger = new Logger(ToolRegistry.name);

  // Registrar uma ferramenta
  register(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      this.logger.warn(`Ferramenta ${tool.name} já registrada, substituindo...`);
    }
    
    this.tools.set(tool.name, tool);
    this.logger.log(`Ferramenta ${tool.name} registrada com sucesso`);
  }

  // Obter uma ferramenta pelo nome
  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  // Obter todas as ferramentas
  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  // Executar uma ferramenta pelo nome
  async execute(name: string, params: any): Promise<any> {
    const tool = this.get(name);
    
    if (!tool) {
      throw new Error(`Ferramenta ${name} não encontrada`);
    }

    return tool.execute(params);
  }

  // Obter descrição de todas as ferramentas (útil para LLMs)
  getToolDescriptions(): Array<{ name: string; description: string; parameters: any }> {
    return Array.from(this.tools.values()).map(tool => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    }));
  }

  // Obter todas as ferramentas como JSON Schema (para uso com LLMs)
  getToolSchemas(): Array<{ type: 'function'; function: any }> {
    return Array.from(this.tools.values()).map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: this.zodSchemaToJSONSchema(tool.parameters),
      },
    }));
  }

  // Converter esquema Zod para JSON Schema
  private zodSchemaToJSONSchema(schema: z.ZodSchema<any>): any {
    if (schema instanceof z.ZodObject) {
      const shape = schema.shape;
      const properties: Record<string, any> = {};
      const required: string[] = [];

      for (const [key, value] of Object.entries(shape)) {
        const propSchema = value as z.ZodTypeAny;
        properties[key] = this.zodTypeToJSONType(propSchema);
        
        if (!(propSchema instanceof z.ZodOptional || propSchema instanceof z.ZodNullable)) {
          required.push(key);
        }
      }

      return {
        type: 'object',
        properties,
        required,
      };
    }

    return {};
  }

  private zodTypeToJSONType(type: z.ZodTypeAny): any {
    if (type instanceof z.ZodString) {
      return { type: 'string' };
    }

    if (type instanceof z.ZodNumber) {
      return { type: 'number' };
    }

    if (type instanceof z.ZodBoolean) {
      return { type: 'boolean' };
    }

    if (type instanceof z.ZodArray) {
      return { type: 'array', items: this.zodTypeToJSONType(type.element as unknown as z.ZodTypeAny) };
    }

    if (type instanceof z.ZodOptional || type instanceof z.ZodNullable) {
      return this.zodTypeToJSONType(type.unwrap() as unknown as z.ZodTypeAny);
    }

    if (type instanceof z.ZodObject) {
      return this.zodSchemaToJSONSchema(type);
    }

    return { type: 'string' };
  }
}

// Instância singleton do registry
export const toolRegistry = new ToolRegistry();

// Função helper para registrar múltiplas ferramentas
export function registerTools(tools: Tool[]): void {
  for (const tool of tools) {
    toolRegistry.register(tool);
  }
}
