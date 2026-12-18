import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Headers,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LeadImportService } from './leads.import.service';

interface AuthenticatedRequest extends Request {
  user?: { id: string; tenantId: string; role: string };
}

interface UploadedCsv {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const maxFileBytes = (() => {
  const configured = Number(process.env.LEAD_IMPORT_MAX_FILE_BYTES);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 10 * 1024 * 1024;
})();

@Controller('leads/import')
export class LeadImportController {
  constructor(private readonly leadImportService: LeadImportService) {}

  @Post('preview')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: maxFileBytes } }))
  async preview(
    @UploadedFile() file: UploadedCsv | undefined,
    @Body('mapping') mappingJson: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer) throw new BadRequestException('Selecione um arquivo CSV.');
    if (!mappingJson) throw new BadRequestException('Informe o mapeamento das colunas.');
    if (!idempotencyKey) throw new BadRequestException('Envie a chave de idempotência da importação.');

    let mapping: Record<string, string>;
    try {
      mapping = JSON.parse(mappingJson) as Record<string, string>;
    } catch {
      throw new BadRequestException('O mapeamento de colunas não contém JSON válido.');
    }
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    if (user.role === 'VIEWER') throw new ForbiddenException('Seu perfil não tem permissão para importar leads.');

    return this.leadImportService.createPreview({
      fileName: file.originalname,
      fileBuffer: file.buffer,
      mapping,
      idempotencyKey,
      tenantId: user.tenantId,
      userId: user.id,
      isRoot: user.role === 'ROOT',
    });
  }
}
