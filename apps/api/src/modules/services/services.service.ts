import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';
import type { Service, ServiceAvailabilityWindow } from '@prisma/client';
import type { Locale } from '../../utils/i18n';
import type {
  ListServicesInput,
  GetServiceInput,
  CreateServiceInput,
  UpdateServiceInput,
  DeleteServiceInput,
  ToggleActiveInput,
} from './services-router.types';

/**
 * Mensagens de erro em PT e EN
 */
const errorMessages = {
  tenantRequired: {
    en: 'Tenant ID is required',
    pt: 'ID do tenant é obrigatório',
  },
  serviceNotFound: {
    en: 'Service not found',
    pt: 'Serviço não encontrado',
  },
  serviceNameExists: {
    en: 'A service with this name already exists',
    pt: 'Já existe um serviço com este nome',
  },
  invalidData: {
    en: 'Invalid data provided',
    pt: 'Dados inválidos fornecidos',
  },
  invalidId: {
    en: 'Invalid service ID',
    pt: 'ID de serviço inválido',
  },
  invalidDuration: {
    en: 'Duration must be at least 1 minute',
    pt: 'Duração deve ser no mínimo 1 minuto',
  },
  invalidPrice: {
    en: 'Price must be non-negative',
    pt: 'Preço deve ser não-negativo',
  },
  nameRequired: {
    en: 'Service name is required',
    pt: 'Nome do serviço é obrigatório',
  },
  availabilityWindowInvalidRange: {
    en: 'Availability window end must be greater than start',
    pt: 'O horário de término deve ser maior que o horário de início',
  },
  availabilityPeriodInvalid: {
    en: 'Available until must be greater than available from',
    pt: 'A data final deve ser maior que a data inicial',
  },
};

function message(key: keyof typeof errorMessages, locale: Locale) {
  return errorMessages[key][locale] ?? errorMessages[key].en;
}

const availabilityWindowsOrderBy = {
  orderBy: [{ dayOfWeek: 'asc' as const }, { startMinutes: 'asc' as const }],
};

function parseDateInput(
  value: Date | string | null | undefined,
  locale: Locale,
): Date | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (isNaN(parsed.getTime())) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: message('invalidData', locale),
    });
  }

  return parsed;
}

type AvailabilityWindowInput = {
  id?: string;
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  active?: boolean;
};

function validateAvailabilityWindows(
  windows: AvailabilityWindowInput[] | undefined,
  locale: Locale,
) {
  if (!windows) return;

  windows.forEach((window) => {
    if (window.endMinutes <= window.startMinutes) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: message('availabilityWindowInvalidRange', locale),
      });
    }
  });
}

function mapWindowInput(window: AvailabilityWindowInput) {
  return {
    dayOfWeek: window.dayOfWeek,
    startMinutes: window.startMinutes,
    endMinutes: window.endMinutes,
    active: window.active ?? true,
  };
}

type ServiceWithWindows = Service & { availabilityWindows: ServiceAvailabilityWindow[] };

function serializeAvailabilityWindow(window: ServiceAvailabilityWindow) {
  return {
    id: window.id,
    dayOfWeek: window.dayOfWeek,
    startMinutes: window.startMinutes,
    endMinutes: window.endMinutes,
    active: window.active ?? true,
    createdAt: window.createdAt,
    updatedAt: window.updatedAt,
  };
}

function serializeService(service: ServiceWithWindows) {
  return {
    id: service.id,
    name: service.name,
    description: service.description ?? null,
    durationMin: service.durationMin,
    price: service.price,
    active: service.active,
    bufferMin: service.bufferMin ?? 0,
    availableFrom: service.availableFrom ?? null,
    availableUntil: service.availableUntil ?? null,
    createdAt: service.createdAt,
    updatedAt: service.updatedAt,
    availabilityWindows: service.availabilityWindows?.map(serializeAvailabilityWindow) ?? [],
  };
}

/**
 * Serviço para gerenciar serviços oferecidos pelo tenant
 */
@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lista todos os serviços do tenant
   */
  async list(params: { tenantId: string; input?: ListServicesInput; locale?: Locale }) {
    const { tenantId, input } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    const where: any = {
      tenantId,
    };

    // Filtrar apenas serviços ativos se solicitado
    if (input?.activeOnly) {
      where.active = true;
    }

    const services = await this.prisma.service.findMany({
      where,
      orderBy: {
        name: 'asc',
      },
      include: {
        availabilityWindows: availabilityWindowsOrderBy,
      },
    });

    return services.map(serializeService);
  }

  /**
   * Obtém um serviço específico
   */
  async get(params: { tenantId: string; input: GetServiceInput; locale?: Locale }) {
    const { tenantId, input } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    const service = await this.prisma.service.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
      include: {
        availabilityWindows: availabilityWindowsOrderBy,
      },
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.serviceNotFound.en,
      });
    }

    return serializeService(service as ServiceWithWindows);
  }

  /**
   * Cria um novo serviço
   */
  async create(params: { tenantId: string; input: CreateServiceInput; locale: Locale }) {
    const { tenantId, input, locale } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    // Validar dados
    if (!input.name || input.name.trim().length === 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.nameRequired.en,
      });
    }

    if (input.durationMin < 1) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.invalidDuration.en,
      });
    }

    if (input.price < 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.invalidPrice.en,
      });
    }

    // Verificar se já existe um serviço com o mesmo nome
    const existingService = await this.prisma.service.findFirst({
      where: {
        tenantId,
        name: input.name,
      },
    });

    if (existingService) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: errorMessages.serviceNameExists.en,
      });
    }

    validateAvailabilityWindows(input.availabilityWindows, locale);

    const availableFrom = parseDateInput(input.availableFrom, locale);
    const availableUntil = parseDateInput(input.availableUntil, locale);

    if (availableFrom && availableUntil && availableUntil <= availableFrom) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: message('availabilityPeriodInvalid', locale),
      });
    }

    const service = await this.prisma.service.create({
      data: {
        tenantId,
        name: input.name,
        description: input.description || null,
        durationMin: input.durationMin,
        price: input.price,
        bufferMin: input.bufferMin ?? 0,
        availableFrom: availableFrom ?? null,
        availableUntil: availableUntil ?? null,
        availabilityWindows: input.availabilityWindows
          ? {
              create: input.availabilityWindows.map(mapWindowInput),
            }
          : undefined,
      },
      include: {
        availabilityWindows: availabilityWindowsOrderBy,
      },
    });

    return service;
  }

  /**
   * Atualiza um serviço existente
   */
  async update(params: { tenantId: string; input: UpdateServiceInput; locale: Locale }) {
    const { tenantId, input, locale } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    // Verificar se o serviço existe e pertence ao tenant
    const existingService = await this.prisma.service.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
      include: {
        availabilityWindows: true,
      },
    });

    if (!existingService) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.serviceNotFound.en,
      });
    }

    // Validar dados opcionais
    if (input.durationMin !== undefined && input.durationMin < 1) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.invalidDuration.en,
      });
    }

    if (input.price !== undefined && input.price < 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.invalidPrice.en,
      });
    }

    // Se estiver alterando o nome, verificar duplicação
    if (input.name && input.name !== existingService.name) {
      const duplicateService = await this.prisma.service.findFirst({
        where: {
          tenantId,
          name: input.name,
          id: { not: input.id },
        },
      });

      if (duplicateService) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: errorMessages.serviceNameExists.en,
        });
      }
    }

    validateAvailabilityWindows(input.availabilityWindows, locale);

    const availableFrom = parseDateInput(input.availableFrom, locale);
    const availableUntil = parseDateInput(input.availableUntil, locale);

    if (availableFrom && availableUntil && availableUntil <= availableFrom) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: message('availabilityPeriodInvalid', locale),
      });
    }

    // Preparar dados para atualização
    const updateData: any = {};
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.durationMin !== undefined) updateData.durationMin = input.durationMin;
    if (input.price !== undefined) updateData.price = input.price;
    if (input.bufferMin !== undefined) updateData.bufferMin = input.bufferMin;
    if (availableFrom !== undefined) updateData.availableFrom = availableFrom;
    if (availableUntil !== undefined) updateData.availableUntil = availableUntil;

    const windowsInput = input.availabilityWindows;

    const service = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.service.update({
        where: { id: input.id },
        data: updateData,
      });

      if (windowsInput) {
        const existingIds = existingService.availabilityWindows.map((w) => w.id);
        const incomingIds = windowsInput.filter((w) => w.id).map((w) => w.id as string);
        const idsToDelete = existingIds.filter((id) => !incomingIds.includes(id));

        if (idsToDelete.length > 0) {
          await tx.serviceAvailabilityWindow.deleteMany({
            where: {
              serviceId: input.id,
              id: { in: idsToDelete },
            },
          });
        }

        for (const windowInput of windowsInput) {
          if (windowInput.id) {
            await tx.serviceAvailabilityWindow.update({
              where: { id: windowInput.id },
              data: mapWindowInput(windowInput),
            });
          } else {
            await tx.serviceAvailabilityWindow.create({
              data: {
                serviceId: input.id,
                ...mapWindowInput(windowInput),
              },
            });
          }
        }
      }

      return tx.service.findUnique({
        where: { id: input.id },
        include: {
          availabilityWindows: availabilityWindowsOrderBy,
        },
      });
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.serviceNotFound.en,
      });
    }

    return serializeService(service as ServiceWithWindows);
  }

  /**
   * Deleta um serviço
   */
  async delete(params: { tenantId: string; input: DeleteServiceInput }) {
    const { tenantId, input } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    // Verificar se o serviço existe e pertence ao tenant
    const existingService = await this.prisma.service.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
    });

    if (!existingService) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.serviceNotFound.en,
      });
    }

    // Deletar serviço
    await this.prisma.service.delete({
      where: { id: input.id },
    });

    return { id: input.id };
  }

  /**
   * Alterna o status ativo/inativo de um serviço
   */
  async toggleActive(params: { tenantId: string; input: ToggleActiveInput }) {
    const { tenantId, input } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    // Verificar se o serviço existe e pertence ao tenant
    const existingService = await this.prisma.service.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
    });

    if (!existingService) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.serviceNotFound.en,
      });
    }

    // Alternar status
    const service = await this.prisma.service.update({
      where: { id: input.id },
      data: {
        active: !existingService.active,
      },
    });

    return {
      id: service.id,
      active: service.active,
    };
  }
}
