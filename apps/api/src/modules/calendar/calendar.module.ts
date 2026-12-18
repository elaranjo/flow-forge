import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../../prisma/prisma.module';
import { CalendarService } from './calendar.service';
import { CalendarSyncService } from './calendar-sync.service';
import { CalendarSyncScheduler } from './calendar-sync.scheduler';
import { CalendarWebhookController } from './calendar-webhook.controller';
import { CalendarSetupController } from './calendar-setup.controller';
import { GoogleCalendarConnector } from './connectors/google-calendar.connector';
import { OutlookCalendarConnector } from './connectors/outlook-calendar.connector';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    ScheduleModule.forRoot(),
    NotificationsModule,
    ActivityModule,
  ],
  controllers: [CalendarWebhookController, CalendarSetupController],
  providers: [
    CalendarService,
    CalendarSyncService,
    CalendarSyncScheduler,
    GoogleCalendarConnector,
    OutlookCalendarConnector,
  ],
  exports: [
    CalendarService,
    CalendarSyncService,
    GoogleCalendarConnector,
    OutlookCalendarConnector,
  ],
})
export class CalendarModule {}
