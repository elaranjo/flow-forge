
import { Shell } from '@/components/shell';
import { PageHeader, PageHeaderHeading } from '@/components/page-header';

import { AvailabilityCalendar } from './_components/availability-calendar';

export default function AvailabilityPage() {
  return (
    <Shell>
      <PageHeader>
        <PageHeaderHeading>Availability</PageHeaderHeading>
      </PageHeader>
      <AvailabilityCalendar />
    </Shell>
  );
}
