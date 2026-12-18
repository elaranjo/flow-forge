/**
 * Marketplace catalog of installable workflow templates.
 *
 * This is a static catalog (no DB table). The `code` field is the
 * SDK-style template code shown in the marketplace UI and passed to
 * `installTemplate`, which converts it into a workflow definition via
 * `WorkflowsService.parseTemplateCode`.
 */
export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: 'Sales' | 'Marketing' | 'Support' | 'Operations' | 'Finance';
  icon: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedTime: string;
  tags: string[];
  code: string;
  previewImage?: string;
  useCases: string[];
  requirements?: string[];
}

export const workflowTemplatesCatalog: WorkflowTemplate[] = [
  // SALES CATEGORY (5 templates)
  {
    id: 'lead-to-customer',
    name: 'Lead to Customer Journey',
    description: 'Complete lead nurturing workflow from first contact to closed deal',
    category: 'Sales',
    icon: '🎯',
    difficulty: 'Intermediate',
    estimatedTime: '10 min',
    tags: ['lead-nurturing', 'sales-automation', 'email-sequences'],
    useCases: [
      'Automate lead follow-up',
      'Score and qualify leads',
      'Notify sales team of hot leads',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const leadToCustomer = createWorkflow({
  id: 'lead-to-customer-journey',
  name: 'Lead to Customer Journey',
  trigger: { event: 'lead.created' },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    await step.sendEmail('welcome', {
      to: lead.email,
      subject: 'Welcome! Let\\'s get started',
      body: \`Hi \${lead.name}, thanks for your interest!\`,
    });

    await step.waitFor('2 days');

    const score = await step.run('calculate-score', async () => {
      return Math.floor(Math.random() * 100);
    });

    if (score > 70) {
      await step.sendNotification('hot-lead', {
        message: \`🔥 Hot lead: \${lead.name} (score: \${score})\`,
        channel: 'sales',
        priority: 'HIGH',
      });
    }

    await step.waitFor('5 days');

    await step.sendEmail('follow-up', {
      to: lead.email,
      subject: 'Ready to take the next step?',
      body: \`Hi \${lead.name}, let's schedule a demo!\`,
    });

    return { success: true, score };
  },
});`,
  },
  {
    id: 'deal-won-celebration',
    name: 'Deal Won Celebration',
    description: 'Celebrate wins and kickstart customer success',
    category: 'Sales',
    icon: '🎉',
    difficulty: 'Beginner',
    estimatedTime: '5 min',
    tags: ['deal-management', 'customer-success', 'onboarding'],
    useCases: [
      'Celebrate team wins',
      'Start customer onboarding',
      'Create follow-up tasks',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const dealWonCelebration = createWorkflow({
  id: 'deal-won-celebration',
  name: 'Deal Won Celebration',
  trigger: { event: 'deal.status.changed', filter: { status: 'WON' } },
  steps: async ({ event, step }) => {
    const deal = event.deal;

    await step.sendNotification('team-celebration', {
      message: \`🎉 \${deal.title} closed! $\${deal.value}\`,
      channel: 'sales',
      priority: 'HIGH',
    });

    await step.sendEmail('customer-welcome', {
      to: deal.contact.email,
      subject: 'Welcome aboard! 🚀',
      body: \`Hi \${deal.contact.name}, we're excited to work with you!\`,
    });

    await step.createTask('kickoff-call', {
      title: \`Schedule kickoff with \${deal.title}\`,
      description: 'Book 30-minute kickoff call',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'sales-pipeline-alerts',
    name: 'Sales Pipeline Alerts',
    description: 'Get notified about important pipeline changes',
    category: 'Sales',
    icon: '📊',
    difficulty: 'Beginner',
    estimatedTime: '5 min',
    tags: ['pipeline-management', 'alerts', 'notifications'],
    useCases: [
      'Track deal stage changes',
      'Alert on stalled deals',
      'Monitor pipeline health',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const pipelineAlerts = createWorkflow({
  id: 'sales-pipeline-alerts',
  name: 'Sales Pipeline Alerts',
  trigger: { event: 'deal.stage.changed' },
  steps: async ({ event, step }) => {
    const deal = event.deal;

    if (deal.stage === 'NEGOTIATION') {
      await step.sendNotification('negotiation-alert', {
        message: \`💼 \${deal.title} entered negotiation stage\`,
        channel: 'sales',
        priority: 'MEDIUM',
      });
    }

    if (deal.daysInStage > 14) {
      await step.sendNotification('stalled-deal', {
        message: \`⚠️ Deal stalled: \${deal.title} (\${deal.daysInStage} days)\`,
        channel: 'sales-management',
        priority: 'HIGH',
      });
    }

    return { success: true };
  },
});`,
  },
  {
    id: 'quote-follow-up',
    name: 'Quote Follow-up Automation',
    description: 'Automatically follow up on sent quotes',
    category: 'Sales',
    icon: '💰',
    difficulty: 'Intermediate',
    estimatedTime: '8 min',
    tags: ['quotes', 'follow-up', 'sales-automation'],
    useCases: [
      'Follow up on quotes',
      'Send reminders',
      'Track quote status',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const quoteFollowUp = createWorkflow({
  id: 'quote-follow-up-automation',
  name: 'Quote Follow-up Automation',
  trigger: { event: 'quote.sent' },
  steps: async ({ event, step }) => {
    const quote = event.quote;

    await step.waitFor('2 days');

    await step.sendEmail('follow-up-1', {
      to: quote.contact.email,
      subject: 'Following up on your quote',
      body: \`Hi \${quote.contact.name}, any questions about the quote?\`,
    });

    await step.waitFor('5 days');

    await step.sendEmail('follow-up-2', {
      to: quote.contact.email,
      subject: 'Quote expires soon',
      body: \`Hi \${quote.contact.name}, your quote expires in 3 days.\`,
    });

    await step.sendNotification('quote-aging', {
      message: \`📄 Quote aging: \${quote.title} - 7 days old\`,
      channel: 'sales',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'meeting-no-show',
    name: 'Meeting No-Show Recovery',
    description: 'Recover from missed meetings automatically',
    category: 'Sales',
    icon: '📅',
    difficulty: 'Beginner',
    estimatedTime: '5 min',
    tags: ['meetings', 'follow-up', 'recovery'],
    useCases: [
      'Handle no-shows gracefully',
      'Reschedule automatically',
      'Maintain engagement',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const meetingNoShow = createWorkflow({
  id: 'meeting-no-show-recovery',
  name: 'Meeting No-Show Recovery',
  trigger: { event: 'meeting.no_show' },
  steps: async ({ event, step }) => {
    const meeting = event.meeting;

    await step.sendEmail('apology-reschedule', {
      to: meeting.attendee.email,
      subject: 'We missed you! Let\\'s reschedule',
      body: \`Hi \${meeting.attendee.name}, sorry we missed you! Click here to reschedule.\`,
    });

    await step.waitFor('1 day');

    await step.sendEmail('reminder', {
      to: meeting.attendee.email,
      subject: 'Still interested?',
      body: \`Hi \${meeting.attendee.name}, we'd still love to chat!\`,
    });

    return { success: true };
  },
});`,
  },

  // MARKETING CATEGORY (5 templates)
  {
    id: 'welcome-series',
    name: 'Welcome Email Series',
    description: '5-email welcome series for new subscribers',
    category: 'Marketing',
    icon: '✉️',
    difficulty: 'Beginner',
    estimatedTime: '10 min',
    tags: ['email-marketing', 'onboarding', 'engagement'],
    useCases: [
      'Welcome new subscribers',
      'Build engagement',
      'Educate about product',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const welcomeSeries = createWorkflow({
  id: 'welcome-email-series',
  name: 'Welcome Email Series',
  trigger: { event: 'subscriber.created' },
  steps: async ({ event, step }) => {
    const subscriber = event.subscriber;

    await step.sendEmail('day-0', {
      to: subscriber.email,
      subject: 'Welcome! 🎉',
      body: \`Hi \${subscriber.name}, welcome to our community!\`,
    });

    await step.waitFor('2 days');
    await step.sendEmail('day-2', {
      to: subscriber.email,
      subject: 'Getting started guide',
      body: 'Here are some tips to get the most out of our platform...',
    });

    await step.waitFor('3 days');
    await step.sendEmail('day-5', {
      to: subscriber.email,
      subject: 'Top features you should know',
      body: 'Check out these powerful features...',
    });

    await step.waitFor('2 days');
    await step.sendEmail('day-7', {
      to: subscriber.email,
      subject: 'Success stories',
      body: 'See how others are using our platform...',
    });

    await step.waitFor('7 days');
    await step.sendEmail('day-14', {
      to: subscriber.email,
      subject: 'We\\'d love your feedback',
      body: 'How has your experience been so far?',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'abandoned-cart',
    name: 'Abandoned Cart Recovery',
    description: 'Win back abandoned carts with smart follow-ups',
    category: 'Marketing',
    icon: '🛒',
    difficulty: 'Intermediate',
    estimatedTime: '8 min',
    tags: ['ecommerce', 'cart-recovery', 'conversion'],
    useCases: [
      'Recover lost sales',
      'Offer incentives',
      'Increase conversion rate',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const abandonedCart = createWorkflow({
  id: 'abandoned-cart-recovery',
  name: 'Abandoned Cart Recovery',
  trigger: { event: 'cart.abandoned' },
  steps: async ({ event, step }) => {
    const cart = event.cart;

    await step.waitFor('1 hour');
    await step.sendEmail('reminder-1', {
      to: cart.customer.email,
      subject: 'You left something behind! 🛒',
      body: \`Hi \${cart.customer.name}, your cart is waiting!\`,
    });

    await step.waitFor('1 day');
    await step.sendEmail('reminder-2-discount', {
      to: cart.customer.email,
      subject: '10% off your cart! 🎁',
      body: 'Use code COMEBACK10 for 10% off!',
    });

    await step.waitFor('2 days');
    await step.sendEmail('final-reminder', {
      to: cart.customer.email,
      subject: 'Last chance! Cart expires soon',
      body: 'Your cart expires in 24 hours!',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'content-drip',
    name: 'Content Drip Campaign',
    description: 'Deliver educational content over time',
    category: 'Marketing',
    icon: '📚',
    difficulty: 'Beginner',
    estimatedTime: '10 min',
    tags: ['content-marketing', 'education', 'engagement'],
    useCases: [
      'Educate leads',
      'Build authority',
      'Nurture relationships',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const contentDrip = createWorkflow({
  id: 'content-drip-campaign',
  name: 'Content Drip Campaign',
  trigger: { event: 'lead.subscribed_to_course' },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    await step.sendEmail('lesson-1', {
      to: lead.email,
      subject: 'Lesson 1: Getting Started',
      body: 'Welcome to the course! Here\\'s lesson 1...',
    });

    await step.waitFor('3 days');
    await step.sendEmail('lesson-2', {
      to: lead.email,
      subject: 'Lesson 2: Advanced Techniques',
      body: 'Ready for lesson 2?',
    });

    await step.waitFor('3 days');
    await step.sendEmail('lesson-3', {
      to: lead.email,
      subject: 'Lesson 3: Best Practices',
      body: 'Let\\'s dive into best practices...',
    });

    await step.waitFor('3 days');
    await step.sendEmail('completion', {
      to: lead.email,
      subject: 'Congratulations! 🎓',
      body: 'You\\'ve completed the course!',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'event-promotion',
    name: 'Event Promotion Sequence',
    description: 'Promote events with automated reminders',
    category: 'Marketing',
    icon: '🎪',
    difficulty: 'Beginner',
    estimatedTime: '5 min',
    tags: ['events', 'webinars', 'reminders'],
    useCases: [
      'Promote webinars',
      'Send event reminders',
      'Increase attendance',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const eventPromotion = createWorkflow({
  id: 'event-promotion-sequence',
  name: 'Event Promotion Sequence',
  trigger: { event: 'event.registration' },
  steps: async ({ event, step }) => {
    const registration = event.registration;

    await step.sendEmail('confirmation', {
      to: registration.email,
      subject: 'You\\'re registered! 🎉',
      body: \`Hi \${registration.name}, see you at the event!\`,
    });

    await step.waitFor('7 days');
    await step.sendEmail('reminder-1-week', {
      to: registration.email,
      subject: 'Event in 1 week!',
      body: 'Looking forward to seeing you!',
    });

    await step.waitFor('6 days');
    await step.sendEmail('reminder-1-day', {
      to: registration.email,
      subject: 'Event tomorrow! 📅',
      body: 'Don\\'t forget - event is tomorrow!',
    });

    await step.waitFor('23 hours');
    await step.sendEmail('reminder-1-hour', {
      to: registration.email,
      subject: 'Starting in 1 hour!',
      body: 'Event starts in 1 hour. Here\\'s the link...',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'referral-program',
    name: 'Referral Program Automation',
    description: 'Automate referral rewards and tracking',
    category: 'Marketing',
    icon: '🤝',
    difficulty: 'Intermediate',
    estimatedTime: '10 min',
    tags: ['referrals', 'growth', 'rewards'],
    useCases: [
      'Track referrals',
      'Reward advocates',
      'Grow through word-of-mouth',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const referralProgram = createWorkflow({
  id: 'referral-program-automation',
  name: 'Referral Program Automation',
  trigger: { event: 'referral.completed' },
  steps: async ({ event, step }) => {
    const referral = event.referral;

    await step.sendEmail('referrer-reward', {
      to: referral.referrer.email,
      subject: 'You earned a reward! 🎁',
      body: \`Thanks for referring \${referral.referred.name}! Here\\'s your reward...\`,
    });

    await step.sendEmail('referred-welcome', {
      to: referral.referred.email,
      subject: 'Welcome from \${referral.referrer.name}!',
      body: 'You\\'ve been referred by a friend!',
    });

    await step.sendNotification('referral-success', {
      message: \`🤝 New referral: \${referral.referrer.name} → \${referral.referred.name}\`,
      channel: 'growth',
    });

    return { success: true };
  },
});`,
  },

  // SUPPORT CATEGORY (3 templates)
  {
    id: 'ticket-escalation',
    name: 'Support Ticket Escalation',
    description: 'Automatically escalate aging tickets',
    category: 'Support',
    icon: '🎫',
    difficulty: 'Intermediate',
    estimatedTime: '8 min',
    tags: ['support', 'escalation', 'sla'],
    useCases: [
      'Enforce SLAs',
      'Escalate urgent issues',
      'Improve response times',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const ticketEscalation = createWorkflow({
  id: 'support-ticket-escalation',
  name: 'Support Ticket Escalation',
  trigger: { event: 'ticket.created' },
  steps: async ({ event, step }) => {
    const ticket = event.ticket;

    if (ticket.priority === 'URGENT') {
      await step.sendNotification('urgent-alert', {
        message: \`🚨 URGENT: \${ticket.title}\`,
        channel: 'support-urgent',
        priority: 'URGENT',
      });
      return { success: true, escalated: true };
    }

    await step.waitFor('4 hours');

    await step.sendNotification('level-1', {
      message: \`⚠️ Ticket aging: \${ticket.title} (4h)\`,
      channel: 'support',
      priority: 'HIGH',
    });

    await step.waitFor('8 hours');

    await step.sendNotification('level-2', {
      message: \`🚨 Critical: \${ticket.title} (12h unresolved)\`,
      channel: 'support-management',
      priority: 'URGENT',
    });

    return { success: true };
  },
});`,
  },
  {
    id: 'customer-satisfaction',
    name: 'CSAT Survey Automation',
    description: 'Collect feedback after ticket resolution',
    category: 'Support',
    icon: '⭐',
    difficulty: 'Beginner',
    estimatedTime: '5 min',
    tags: ['feedback', 'csat', 'quality'],
    useCases: [
      'Measure satisfaction',
      'Collect feedback',
      'Improve service quality',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const csatSurvey = createWorkflow({
  id: 'csat-survey-automation',
  name: 'CSAT Survey Automation',
  trigger: { event: 'ticket.resolved' },
  steps: async ({ event, step }) => {
    const ticket = event.ticket;

    await step.waitFor('1 hour');

    await step.sendEmail('csat-survey', {
      to: ticket.customer.email,
      subject: 'How did we do?',
      body: \`Hi \${ticket.customer.name}, please rate your support experience.\`,
    });

    await step.waitFor('3 days');

    const response = await step.run('check-response', async () => {
      return null;
    });

    if (!response) {
      await step.sendEmail('survey-reminder', {
        to: ticket.customer.email,
        subject: 'Quick feedback request',
        body: 'We\\'d love to hear your thoughts!',
      });
    }

    return { success: true };
  },
});`,
  },
  {
    id: 'knowledge-base-suggestion',
    name: 'Knowledge Base Suggestions',
    description: 'Suggest relevant articles to customers',
    category: 'Support',
    icon: '📖',
    difficulty: 'Advanced',
    estimatedTime: '12 min',
    tags: ['knowledge-base', 'self-service', 'ai'],
    useCases: [
      'Reduce ticket volume',
      'Enable self-service',
      'Improve resolution time',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const kbSuggestions = createWorkflow({
  id: 'knowledge-base-suggestions',
  name: 'Knowledge Base Suggestions',
  trigger: { event: 'ticket.created' },
  steps: async ({ event, step }) => {
    const ticket = event.ticket;

    const articles = await step.run('find-articles', async () => {
      return [
        { title: 'How to reset password', url: 'https://kb.example.com/1' },
        { title: 'Common login issues', url: 'https://kb.example.com/2' },
      ];
    });

    await step.sendEmail('kb-suggestions', {
      to: ticket.customer.email,
      subject: 'These articles might help',
      body: \`Hi \${ticket.customer.name}, while we work on your ticket, these might help...\`,
    });

    return { success: true, suggestedArticles: articles.length };
  },
});`,
  },

  // OPERATIONS CATEGORY (2 templates)
  {
    id: 'weekly-report',
    name: 'Weekly Operations Report',
    description: 'Automated weekly metrics and KPIs',
    category: 'Operations',
    icon: '📊',
    difficulty: 'Intermediate',
    estimatedTime: '10 min',
    tags: ['reporting', 'metrics', 'kpis'],
    useCases: [
      'Track KPIs',
      'Share metrics with team',
      'Monitor performance',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const weeklyReport = createWorkflow({
  id: 'weekly-operations-report',
  name: 'Weekly Operations Report',
  trigger: { schedule: '0 9 * * 1' },
  steps: async ({ step }) => {
    const metrics = await step.run('collect-metrics', async () => {
      return {
        deals: 42,
        revenue: 250000,
        tickets: 156,
        satisfaction: 4.5,
      };
    });

    await step.sendEmail('weekly-report', {
      to: 'team@company.com',
      subject: 'Weekly Operations Report',
      body: \`
        📊 Weekly Report
        
        Deals: \${metrics.deals}
        Revenue: $\${metrics.revenue}
        Tickets: \${metrics.tickets}
        CSAT: \${metrics.satisfaction}/5
      \`,
    });

    return { success: true, metrics };
  },
});`,
  },

  {
    id: 'ai-scheduling-agent',
    name: 'AI Scheduling Agent',
    description:
      'Intelligent scheduling agent that manages appointments, checks calendar availability, and handles the full booking lifecycle with AI-powered service matching. Uses your configured integrations (WhatsApp, Google Calendar, Email) directly.',
    category: 'Operations',
    icon: '📅',
    difficulty: 'Advanced',
    estimatedTime: '15 min',
    tags: ['scheduling', 'calendar', 'ai-agent', 'appointments', 'booking', 'whatsapp', 'integrations'],
    requirements: [
      'Google Calendar integration configured in Settings > Integrations',
      'WhatsApp or Telegram integration configured for customer messaging',
      'Service catalog registered in Settings > Services',
    ],
    useCases: [
      'Book appointments automatically via AI-driven conversation',
      'Check real-time availability on your configured Google Calendar',
      'Cancel and reschedule existing appointments with automatic notifications',
      'Send booking confirmations and reminders via WhatsApp or Email',
      'AI-powered service matching from your Knowledge Base',
    ],
    code: `// AI Scheduling Agent — Visual Workflow Nodes
//
// This template uses integration nodes connected to your
// platform settings. Configure your integrations in
// Settings > Integrations before activating.
//
// Node types used:
//   knowledgeBase  — Service catalog with descriptions & pricing
//   aiDecision     — AI matches customer request to a service
//   googleCalendar — Check availability, book, cancel (from your integration)
//   whatsappMessage — Send messages via your WhatsApp connection
//   platformEmail  — Send emails via platform email service
//   sendNotification — Internal team notifications

// 1. Trigger: appointment.requested
//    Starts when a customer requests an appointment

// 2. Knowledge Base: Service Catalog
//    Contains your service descriptions, durations, and prices
//    Edit the content in the node config panel

// 3. AI Decision: Match Service
//    AI analyzes the customer message and matches it to a service
//    from the Knowledge Base node

// 4. Switch: Check Action Type
//    Routes to cancel, reschedule, or book flows

// 5a. Google Calendar: Cancel Appointment
//     Uses your configured Google Calendar integration
//     to cancel the existing booking

// 5b. Google Calendar: Check Availability
//     Queries your calendar for available time slots
//     Selects the calendar resource from your integrations

// 6. WhatsApp Message: Offer Time Slots
//    Sends available slots to the customer via WhatsApp
//    Uses the WhatsApp number configured in your integrations

// 7. Wait for Event: Customer Selection
//    Pauses workflow until customer selects a time slot

// 8. Google Calendar: Create Booking
//    Books the selected slot on your Google Calendar

// 9. Send Notification: Booking Confirmation
//    Notifies the team about the new booking

// 10. Delay: Wait Until 24h Before
//     Waits until 24 hours before the appointment

// 11. Platform Email: Send Reminder
//     Sends a reminder email to the customer
//     Uses the platform's email service`,
  },

  // FINANCE CATEGORY (1 template)
  {
    id: 'payment-reminder',
    name: 'Payment Reminder Sequence',
    description: 'Automated payment reminders and recovery',
    category: 'Finance',
    icon: '💳',
    difficulty: 'Intermediate',
    estimatedTime: '8 min',
    tags: ['billing', 'payments', 'collections'],
    useCases: [
      'Reduce late payments',
      'Automate reminders',
      'Improve cash flow',
    ],
    code: `import { createWorkflow } from '@flowforge/sdk';

export const paymentReminder = createWorkflow({
  id: 'payment-reminder-sequence',
  name: 'Payment Reminder Sequence',
  trigger: { event: 'invoice.overdue' },
  steps: async ({ event, step }) => {
    const invoice = event.invoice;

    await step.sendEmail('reminder-1', {
      to: invoice.customer.email,
      subject: 'Payment reminder',
      body: \`Hi \${invoice.customer.name}, your payment is overdue.\`,
    });

    await step.waitFor('3 days');
    await step.sendEmail('reminder-2', {
      to: invoice.customer.email,
      subject: 'Second payment reminder',
      body: 'Please settle your outstanding balance.',
    });

    await step.waitFor('4 days');
    await step.sendNotification('collections-alert', {
      message: \`💰 Invoice \${invoice.number} - 7 days overdue\`,
      channel: 'finance',
      priority: 'HIGH',
    });

    return { success: true };
  },
});`,
  },
];
