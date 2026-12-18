import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { LEAD_EVENTS, type LeadCreatedEvent } from '../leads/lead.events';
import { SalesSequencesService } from './sales-sequences.service';

interface DealLifecycleEvent {
  tenantId: string;
  dealId: string;
  ownerId?: string | null;
  userId?: string;
  status?: string;
}

@Injectable()
export class SalesSequencesEvents {
  constructor(private readonly sequences: SalesSequencesService) {}

  @OnEvent(LEAD_EVENTS.CREATED)
  async onLeadCreated(event: LeadCreatedEvent): Promise<void> {
    await this.sequences.enrollForCreatedLead({ tenantId: event.tenantId, leadId: event.leadId, ownerId: event.lead.ownerId, userId: event.userId });
  }

  @OnEvent('deal.created')
  async onDealCreated(event: DealLifecycleEvent): Promise<void> {
    await this.sequences.enrollForCreatedDeal(event);
  }

  @OnEvent('deal.updated')
  async onDealUpdated(event: DealLifecycleEvent): Promise<void> {
    if (event.status === 'WON' || event.status === 'LOST') await this.sequences.stopForClosedDeal(event);
  }
}
