import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowExecutor } from './workflow.executor';
import { LeadCreatedEvent, LeadUpdatedEvent, LeadStatusChangedEvent, LEAD_EVENTS } from '../leads/lead.events';
import type { WorkflowDefinition } from './workflow-dsl.schema';

/**
 * Service responsible for listening to domain events and triggering workflows
 * This is the bridge between business events and workflow execution
 */
@Injectable()
export class WorkflowTriggerService {
  private readonly logger = new Logger(WorkflowTriggerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflowExecutor: WorkflowExecutor,
  ) {}

  /**
   * Handles lead.created events and triggers matching workflows
   */
  @OnEvent(LEAD_EVENTS.CREATED)
  async handleLeadCreated(event: LeadCreatedEvent): Promise<void> {
    this.logger.log(`Lead created event received: ${event.leadId} in tenant ${event.tenantId}`);

    try {
      await this.triggerWorkflowsForEvent(LEAD_EVENTS.CREATED, event.tenantId, {
        leadId: event.leadId,
        lead: event.lead,
        userId: event.userId,
        timestamp: event.timestamp,
      });
    } catch (error) {
      this.logger.error(
        `Failed to trigger workflows for lead.created event: ${event.leadId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Handles lead.updated events and triggers matching workflows
   */
  @OnEvent(LEAD_EVENTS.UPDATED)
  async handleLeadUpdated(event: LeadUpdatedEvent): Promise<void> {
    this.logger.log(`Lead updated event received: ${event.leadId} in tenant ${event.tenantId}`);

    try {
      await this.triggerWorkflowsForEvent(LEAD_EVENTS.UPDATED, event.tenantId, {
        leadId: event.leadId,
        lead: event.lead,
        changes: event.changes,
        userId: event.userId,
        timestamp: event.timestamp,
      });
    } catch (error) {
      this.logger.error(
        `Failed to trigger workflows for lead.updated event: ${event.leadId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Handles lead.status.changed events and triggers matching workflows
   */
  @OnEvent(LEAD_EVENTS.STATUS_CHANGED)
  async handleLeadStatusChanged(event: LeadStatusChangedEvent): Promise<void> {
    this.logger.log(
      `Lead status changed event received: ${event.leadId} (${event.fromStatus} → ${event.toStatus})`,
    );

    try {
      await this.triggerWorkflowsForEvent(LEAD_EVENTS.STATUS_CHANGED, event.tenantId, {
        leadId: event.leadId,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        userId: event.userId,
        timestamp: event.timestamp,
      });
    } catch (error) {
      this.logger.error(
        `Failed to trigger workflows for lead.status.changed event: ${event.leadId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Core method to find and execute workflows matching an event type
   */
  private async triggerWorkflowsForEvent(
    eventType: string,
    tenantId: string,
    eventData: Record<string, any>,
  ): Promise<void> {
    // Find all active workflows for this tenant with EVENT trigger matching this event type
    const workflows = await this.prisma.workflow.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
      },
    });

    // Filter workflows that have a trigger node matching this event
    const matchingWorkflows = workflows.filter((workflow) => {
      const definition = workflow.definition as WorkflowDefinition;
      
      // Find trigger nodes with EVENT type and matching eventType
      const hasTrigger = definition.nodes.some(
        (node) =>
          node.type === 'TRIGGER' &&
          node.config.triggerType === 'EVENT' &&
          node.config.eventType === eventType,
      );

      return hasTrigger;
    });

    this.logger.log(
      `Found ${matchingWorkflows.length} workflows to trigger for event ${eventType} in tenant ${tenantId}`,
    );

    // Execute each matching workflow asynchronously
    for (const workflow of matchingWorkflows) {
      try {
        this.logger.log(`Triggering workflow ${workflow.id} (${workflow.name}) for event ${eventType}`);

        // Execute workflow with event data as input
        await this.workflowExecutor.execute({
          workflowId: workflow.id,
          input: eventData,
          context: {
            tenantId,
            userId: eventData.userId,
            entityId: eventData.leadId,
            entityType: 'LEAD',
          },
        });

        this.logger.log(`Successfully triggered workflow ${workflow.id} for event ${eventType}`);
      } catch (error) {
        this.logger.error(
          `Failed to execute workflow ${workflow.id} for event ${eventType}`,
          error instanceof Error ? error.stack : String(error),
        );
        // Continue with other workflows even if one fails
      }
    }
  }
}
