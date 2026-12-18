/**
 * Tipos puros de calendário — sem dependências de runtime (googleapis, node-fetch,
 * módulos nativos do Node). Consumíveis pelo frontend sem arrastar o grafo do backend.
 */

// Definição do enum CalendarProvider para uso até que o Prisma Client seja atualizado
export enum CalendarProvider {
  GOOGLE = 'GOOGLE',
  OUTLOOK = 'OUTLOOK',
}

/**
 * Interface para horários disponíveis
 */
export interface TimeSlot {
  start: Date;
  end: Date;
  available: boolean;
}

// Slot de tempo associado a um recurso específico
export interface ResourceTimeSlot extends TimeSlot {
  resourceId: string;
}

/**
 * Interface para criar agendamento
 */
export interface CreateAppointmentInput {
  date: Date;
  duration: number; // em minutos
  title: string;
  customerName: string;
  description?: string;
  location?: string;
}

/**
 * Interface para atualizar agendamento
 */
export interface UpdateAppointmentInput {
  eventId: string;
  date?: Date;
  duration?: number;
  title?: string;
  customerName?: string;
  description?: string;
  location?: string;
}
