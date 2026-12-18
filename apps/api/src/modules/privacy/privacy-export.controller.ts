import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreatePrivacyExportRequestDto } from './create-privacy-export-request.dto';
import { PrivacyExportRequester, PrivacyExportService } from './privacy-export.service';

interface AuthenticatedPrivacyRequest extends Request {
  user: PrivacyExportRequester;
}

@Controller('privacy/exports')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class PrivacyExportController {
  constructor(private readonly privacyExportService: PrivacyExportService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() input: CreatePrivacyExportRequestDto, @Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyExportService.createRequest(request.user, input.scope);
  }

  @Get()
  listMine(@Req() request: AuthenticatedPrivacyRequest) {
    return this.privacyExportService.listOwnRequests(request.user);
  }

  @Get(':protocol/download')
  async download(@Req() request: AuthenticatedPrivacyRequest, @Res() response: Response) {
    const rawProtocol = request.params.protocol;
    const protocol = Array.isArray(rawProtocol) ? '' : rawProtocol;
    const artifact = await this.privacyExportService.download(request.user, protocol);
    response.setHeader('Content-Type', 'application/gzip');
    response.setHeader('Content-Disposition', `attachment; filename="${artifact.fileName}"`);
    response.setHeader('Content-Length', artifact.buffer.byteLength);
    response.setHeader('X-Content-SHA256', artifact.sha256);
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(artifact.buffer);
  }
}
