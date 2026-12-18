
import { Shell } from '@/components/shell';
import { PageHeader, PageHeaderHeading } from '@/components/page-header';

import { Services } from './_components/services';

export default function ServicesPage() {
  return (
    <Shell>
      <PageHeader>
        <PageHeaderHeading>Services</PageHeaderHeading>
      </PageHeader>
      <Services />
    </Shell>
  );
}
