import { BadRequestException, Body, Controller, ForbiddenException, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { once } from 'node:events';
import { LeadExportSchema } from './leads.dto';
import { LeadExportsService } from './lead-exports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user?: { id: string; tenantId: string; role: string };
}

@Controller('leads')
export class LeadExportController {
  constructor(private readonly leadExportsService: LeadExportsService) {}

  @Post('export')
  @UseGuards(JwtAuthGuard)
  async exportCsv(@Body() body: unknown, @Req() request: AuthenticatedRequest, @Res() response: Response): Promise<void> {
    const user = request.user;
    if (!user?.id || !user.tenantId) throw new BadRequestException('A sessão não contém um tenant válido.');
    if (!['ROOT', 'ADMIN', 'MANAGER'].includes(user.role)) {
      await this.leadExportsService.auditDeniedAttempt({
        tenantId: user.tenantId,
        userId: user.id,
        input: body,
        ipAddress: request.ip,
        userAgent: request.get('user-agent'),
      });
      throw new ForbiddenException('Seu perfil não tem permissão para exportar leads.');
    }
    const parsed = LeadExportSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((issue) => issue.message).join('; '));

    const stream = this.leadExportsService.streamCsv({ tenantId: user.tenantId, userId: user.id, input: parsed.data });
    const first = await stream.next();
    response.status(200);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="flowforge-leads-export.csv"');
    response.setHeader('Cache-Control', 'no-store');
    if (!response.write(first.value ?? '')) await once(response, 'drain');
    for await (const chunk of stream) {
      if (!response.write(chunk)) await once(response, 'drain');
    }
    response.end();
  }
}
