import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, Param, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConfirmDealImportSchema, DealImportMappingSchema, RecordImportedCloseDateSchema } from './deal-import.dto';
import { DealImportService } from './deal-import.service';

interface AuthenticatedRequest extends Request {
  user?: { id: string; tenantId: string; role: string };
}
interface UploadedCsv { originalname: string; buffer: Buffer }

const maxFileBytes = (() => {
  const configured = Number(process.env.DEAL_IMPORT_MAX_FILE_BYTES);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 10 * 1024 * 1024;
})();

@Controller('deals/import')
export class DealImportController {
  constructor(private readonly dealImportService: DealImportService) {}

  @Get(':batchId')
  @UseGuards(JwtAuthGuard)
  async result(@Param('batchId') batchId: string, @Req() request: AuthenticatedRequest) {
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    return this.dealImportService.getImportResult(batchId, user.tenantId);
  }

  @Post('preview')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: maxFileBytes } }))
  async preview(
    @UploadedFile() file: UploadedCsv | undefined,
    @Body('mapping') mappingJson: string | undefined,
    @Body('closeDateSourceAttested') attestedValue: string | undefined,
    @Body('closeDateSourceName') sourceName: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file?.buffer) throw new BadRequestException('Selecione um arquivo CSV.');
    if (!mappingJson) throw new BadRequestException('Informe o mapeamento das colunas.');
    if (!idempotencyKey) throw new BadRequestException('Envie a chave de idempotência da importação.');
    let mapping: unknown;
    try { mapping = JSON.parse(mappingJson); } catch { throw new BadRequestException('O mapeamento de colunas não contém JSON válido.'); }
    const parsedMapping = DealImportMappingSchema.safeParse(mapping);
    if (!parsedMapping.success) throw new BadRequestException(parsedMapping.error.issues[0]?.message ?? 'Mapeamento inválido.');
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    if (user.role === 'VIEWER') throw new ForbiddenException('Seu perfil não tem permissão para importar oportunidades.');
    if (attestedValue !== undefined && attestedValue !== 'true' && attestedValue !== 'false') throw new BadRequestException('A confirmação da origem da data é inválida.');
    return this.dealImportService.createPreview({
      fileName: file.originalname, fileBuffer: file.buffer, mapping: parsedMapping.data, idempotencyKey,
      tenantId: user.tenantId, userId: user.id, isRoot: user.role === 'ROOT',
      closeDateSourceAttested: attestedValue === 'true', closeDateSourceName: sourceName,
    });
  }

  @Post('confirm')
  @UseGuards(JwtAuthGuard)
  async confirm(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const parsed = ConfirmDealImportSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Decisões de importação inválidas.');
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    if (user.role === 'VIEWER') throw new ForbiddenException('Seu perfil não tem permissão para confirmar importações.');
    return this.dealImportService.confirmImport(parsed.data, user.tenantId, user.id);
  }

  @Post('record-close-date')
  @UseGuards(JwtAuthGuard)
  async recordCloseDate(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const parsed = RecordImportedCloseDateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Data de fechamento inválida.');
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    if (user.role === 'VIEWER') throw new ForbiddenException('Seu perfil não tem permissão para corrigir dados da oportunidade.');
    return this.dealImportService.recordImportedCloseDate(parsed.data, user.tenantId, user.id);
  }
}
