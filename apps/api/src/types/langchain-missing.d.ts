/**
 * Ambient declarations for packages that are referenced by the codebase but
 * are not installed / do not expose TypeScript types for the API's resolvers.
 *
 * These keep type checking happy without changing runtime behavior. They are
 * intentionally minimal — only the surface area actually used by the code.
 */

declare module 'langchain/text_splitter' {
  export class RecursiveCharacterTextSplitter {
    constructor(options?: {
      chunkSize?: number;
      chunkOverlap?: number;
      separators?: string[];
    });
    splitText(text: string): Promise<string[]>;
    splitDocuments(documents: any[]): Promise<any[]>;
    createDocuments(
      texts: string[],
      metadatas?: Record<string, any>[],
    ): Promise<any[]>;
  }
}

declare module 'mammoth' {
  export interface ExtractRawTextResult {
    value: string;
    messages: any[];
  }
  export function extractRawText(input: {
    buffer: Buffer;
  }): Promise<ExtractRawTextResult>;
}

declare module 'xlsx' {
  export interface WorkBook {
    SheetNames: string[];
    Sheets: Record<string, any>;
  }
  export function read(data: any, opts?: Record<string, any>): WorkBook;
  export const utils: {
    sheet_to_txt(worksheet: any): string;
    sheet_to_json(worksheet: any, opts?: Record<string, any>): any[];
  };
}

declare module '@nestjs/swagger' {
  export function ApiTags(...tags: string[]): MethodDecorator & ClassDecorator;
  export function ApiOperation(options: Record<string, any>): MethodDecorator;
  export function ApiResponse(options: Record<string, any>): MethodDecorator;
  export function ApiQuery(options: Record<string, any>): MethodDecorator;
  export function ApiBody(options: Record<string, any>): MethodDecorator;
  export function ApiParam(options: Record<string, any>): MethodDecorator;
  export function ApiProperty(options?: Record<string, any>): PropertyDecorator;
  export function ApiPropertyOptional(
    options?: Record<string, any>,
  ): PropertyDecorator;
}
