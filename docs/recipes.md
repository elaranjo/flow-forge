# Workflow Recipes

10 production-ready workflow examples you can use immediately.

## Table of Contents

1. [Lead Nurture Campaign](#1-lead-nurture-campaign)
2. [Deal Won Automation](#2-deal-won-automation)
3. [Abandoned Cart Recovery](#3-abandoned-cart-recovery)
4. [Weekly Sales Report](#4-weekly-sales-report)
5. [Customer Onboarding](#5-customer-onboarding)
6. [Support Ticket Escalation](#6-support-ticket-escalation)
7. [Data Sync to External CRM](#7-data-sync-to-external-crm)
8. [Lead Scoring & Qualification](#8-lead-scoring--qualification)
9. [Contract Renewal Reminder](#9-contract-renewal-reminder)
10. [Failed Payment Recovery](#10-failed-payment-recovery)

---

## 1. Lead Nurture Campaign

**Use Case:** Automatically nurture new leads with a series of emails over time.

**Trigger:** When a new lead is created

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const leadNurture = createWorkflow({
  id: 'lead-nurture-campaign',
  name: 'Lead Nurture Campaign',
  trigger: {
    event: 'lead.created',
  },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    // Day 0: Welcome email
    await step.sendEmail('day-0-welcome', {
      to: lead.email,
      subject: 'Welcome to FlowForge!',
      body: `Hi ${lead.name},\n\nWelcome! We're excited to have you here.`,
    });

    // Day 3: Getting started guide
    await step.waitFor('3 days');
    await step.sendEmail('day-3-guide', {
      to: lead.email,
      subject: 'Getting Started with FlowForge',
      body: `Hi ${lead.name},\n\nHere are some tips to get you started...`,
    });

    // Day 7: Case study
    await step.waitFor('4 days');
    await step.sendEmail('day-7-case-study', {
      to: lead.email,
      subject: 'How Companies Use FlowForge',
      body: `Hi ${lead.name},\n\nCheck out how other companies are using FlowForge...`,
    });

    // Calculate engagement score
    const score = await step.run('calculate-score', async () => {
      // Your scoring logic here
      return Math.random() * 100;
    });

    // Day 14: High-value leads get sales notification
    await step.waitFor('7 days');
    if (score > 70) {
      await step.sendNotification('hot-lead-alert', {
        message: `🔥 Hot lead: ${lead.name} (score: ${score})`,
        channel: 'sales',
        priority: 'HIGH',
      });
    }

    return { success: true, finalScore: score };
  },
});
```

---

## 2. Deal Won Automation

**Use Case:** Automate post-sale activities when a deal is won.

**Trigger:** When deal status changes to WON

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const dealWon = createWorkflow({
  id: 'deal-won-automation',
  name: 'Deal Won Automation',
  trigger: {
    event: 'deal.status.changed',
    filter: { status: 'WON' },
  },
  steps: async ({ event, step }) => {
    const deal = event.deal;

    // Create onboarding task
    await step.createTask('onboarding-task', {
      title: `Onboard ${deal.title}`,
      description: 'Schedule kickoff call and send welcome package',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      dealId: deal.id,
    });

    // Send congratulations email to customer
    await step.sendEmail('customer-congrats', {
      to: deal.contact.email,
      subject: 'Welcome Aboard! 🎉',
      body: `Hi ${deal.contact.name},\n\nCongratulations! We're thrilled to work with you.`,
    });

    // Notify internal team
    await step.sendNotification('team-notification', {
      message: `🎉 New customer: ${deal.title} - $${deal.value}`,
      channel: 'sales',
      priority: 'HIGH',
    });

    // Sync to external CRM
    await step.webhook('crm-sync', {
      url: process.env.CRM_WEBHOOK_URL!,
      method: 'POST',
      body: {
        dealId: deal.id,
        status: 'WON',
        value: deal.value,
        customer: deal.contact,
      },
    });

    // Wait 1 week, then send onboarding survey
    await step.waitFor('7 days');
    await step.sendEmail('onboarding-survey', {
      to: deal.contact.email,
      subject: 'How is your onboarding going?',
      body: `Hi ${deal.contact.name},\n\nWe'd love to hear about your experience so far!`,
    });

    return { success: true };
  },
});
```

---

## 3. Abandoned Cart Recovery

**Use Case:** Recover abandoned carts with automated follow-up emails.

**Trigger:** When a cart is abandoned

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const abandonedCart = createWorkflow({
  id: 'abandoned-cart-recovery',
  name: 'Abandoned Cart Recovery',
  trigger: {
    event: 'cart.abandoned',
  },
  steps: async ({ event, step }) => {
    const cart = event.cart;
    const customer = event.customer;

    // Wait 1 hour
    await step.waitFor('1 hour');

    // First reminder
    await step.sendEmail('reminder-1', {
      to: customer.email,
      subject: 'You left something behind! 🛒',
      body: `Hi ${customer.name},\n\nYou have ${cart.items.length} items waiting in your cart.`,
    });

    // Wait 24 hours
    await step.waitFor('23 hours');

    // Second reminder with discount
    await step.sendEmail('reminder-2-discount', {
      to: customer.email,
      subject: '10% off your cart! 🎁',
      body: `Hi ${customer.name},\n\nUse code COMEBACK10 for 10% off your order!`,
    });

    // Wait 3 days
    await step.waitFor('2 days');

    // Final reminder
    await step.sendEmail('reminder-3-final', {
      to: customer.email,
      subject: 'Last chance! Your cart expires soon',
      body: `Hi ${customer.name},\n\nYour cart will expire in 24 hours. Don't miss out!`,
    });

    return { success: true };
  },
});
```

---

## 4. Weekly Sales Report

**Use Case:** Generate and send weekly sales reports to the team.

**Trigger:** Every Monday at 9 AM

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const weeklyReport = createWorkflow({
  id: 'weekly-sales-report',
  name: 'Weekly Sales Report',
  trigger: {
    schedule: '0 9 * * 1', // Every Monday at 9 AM
  },
  steps: async ({ step }) => {
    // Generate report data
    const report = await step.run('generate-report', async () => {
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - 7);

      // Your data fetching logic here
      return {
        totalDeals: 42,
        wonDeals: 15,
        totalRevenue: 250000,
        conversionRate: 35.7,
        topPerformer: 'John Doe',
      };
    });

    // Send report to team
    await step.sendEmail('weekly-report', {
      to: ['sales@company.com', 'management@company.com'],
      subject: `Weekly Sales Report - ${new Date().toLocaleDateString()}`,
      body: `
        📊 Weekly Sales Report
        
        Total Deals: ${report.totalDeals}
        Won Deals: ${report.wonDeals}
        Total Revenue: $${report.totalRevenue.toLocaleString()}
        Conversion Rate: ${report.conversionRate}%
        Top Performer: ${report.topPerformer}
        
        Great work team! 🎉
      `,
    });

    // Post to Slack
    await step.webhook('slack-notification', {
      url: process.env.SLACK_WEBHOOK_URL!,
      method: 'POST',
      body: {
        text: `📊 Weekly Sales Report: ${report.wonDeals} deals won, $${report.totalRevenue.toLocaleString()} revenue`,
      },
    });

    return { success: true, report };
  },
});
```

---

## 5. Customer Onboarding

**Use Case:** Guide new customers through onboarding with automated touchpoints.

**Trigger:** When a customer signs up

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const customerOnboarding = createWorkflow({
  id: 'customer-onboarding',
  name: 'Customer Onboarding',
  trigger: {
    event: 'customer.created',
  },
  steps: async ({ event, step }) => {
    const customer = event.customer;

    // Day 0: Welcome email
    await step.sendEmail('welcome', {
      to: customer.email,
      subject: 'Welcome to FlowForge! 🚀',
      body: `Hi ${customer.name},\n\nLet's get you started!`,
    });

    // Create onboarding task
    await step.createTask('setup-call', {
      title: `Schedule onboarding call with ${customer.name}`,
      description: 'Book 30-minute intro call',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });

    // Day 1: Setup guide
    await step.waitFor('1 day');
    await step.sendEmail('setup-guide', {
      to: customer.email,
      subject: 'Your Setup Guide',
      body: `Hi ${customer.name},\n\nHere's your step-by-step setup guide...`,
    });

    // Day 3: Check-in
    await step.waitFor('2 days');
    await step.sendEmail('check-in', {
      to: customer.email,
      subject: 'How are things going?',
      body: `Hi ${customer.name},\n\nJust checking in! Any questions?`,
    });

    // Day 7: Feature highlights
    await step.waitFor('4 days');
    await step.sendEmail('features', {
      to: customer.email,
      subject: 'Top Features You Should Know',
      body: `Hi ${customer.name},\n\nHere are some powerful features...`,
    });

    // Day 14: Success check
    await step.waitFor('7 days');
    const isActive = await step.run('check-activity', async () => {
      // Check if customer is actively using the product
      return Math.random() > 0.3;
    });

    if (!isActive) {
      await step.sendNotification('inactive-customer', {
        message: `⚠️ Customer ${customer.name} appears inactive`,
        channel: 'customer-success',
        priority: 'MEDIUM',
      });
    }

    return { success: true, isActive };
  },
});
```

---

## 6. Support Ticket Escalation

**Use Case:** Automatically escalate high-priority or aging support tickets.

**Trigger:** When a support ticket is created or updated

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const ticketEscalation = createWorkflow({
  id: 'support-ticket-escalation',
  name: 'Support Ticket Escalation',
  trigger: {
    event: 'ticket.created',
  },
  steps: async ({ event, step }) => {
    const ticket = event.ticket;

    // Check if high priority
    if (ticket.priority === 'URGENT') {
      await step.sendNotification('urgent-ticket', {
        message: `🚨 URGENT: ${ticket.title}`,
        channel: 'support-urgent',
        priority: 'URGENT',
        recipients: ['support-manager@company.com'],
      });
      return { success: true, escalated: true };
    }

    // Wait 4 hours for response
    await step.waitFor('4 hours');

    // Check if still unresolved
    const status = await step.run('check-status', async () => {
      // Check ticket status
      return 'OPEN';
    });

    if (status === 'OPEN') {
      await step.sendNotification('escalation-level-1', {
        message: `⚠️ Ticket aging: ${ticket.title} (4 hours old)`,
        channel: 'support',
        priority: 'HIGH',
      });
    }

    // Wait another 8 hours
    await step.waitFor('8 hours');

    const finalStatus = await step.run('final-check', async () => {
      return 'OPEN';
    });

    if (finalStatus === 'OPEN') {
      await step.sendNotification('escalation-level-2', {
        message: `🚨 Critical: ${ticket.title} unresolved for 12 hours`,
        channel: 'support-urgent',
        priority: 'URGENT',
        recipients: ['support-manager@company.com', 'cto@company.com'],
      });
    }

    return { success: true, finalStatus };
  },
});
```

---

## 7. Data Sync to External CRM

**Use Case:** Keep external CRM in sync with FlowForge data.

**Trigger:** When contact is updated

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const crmSync = createWorkflow({
  id: 'crm-data-sync',
  name: 'CRM Data Sync',
  trigger: {
    event: 'contact.updated',
  },
  steps: async ({ event, step }) => {
    const contact = event.contact;

    // Sync to external CRM
    const syncResult = await step.webhook('sync-to-crm', {
      url: `${process.env.EXTERNAL_CRM_URL}/contacts/${contact.externalId}`,
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${process.env.EXTERNAL_CRM_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: {
        id: contact.externalId,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        company: contact.company,
        lastUpdated: new Date().toISOString(),
      },
      timeout: 10000,
    });

    // Check sync status
    const success = await step.run('verify-sync', async () => {
      return syncResult.status === 'success';
    });

    if (!success) {
      // Retry with exponential backoff
      await step.waitFor('30 seconds');
      
      await step.webhook('retry-sync', {
        url: `${process.env.EXTERNAL_CRM_URL}/contacts/${contact.externalId}`,
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${process.env.EXTERNAL_CRM_TOKEN}`,
        },
        body: {
          id: contact.externalId,
          name: contact.name,
          email: contact.email,
        },
      });
    }

    return { success, syncResult };
  },
});
```

---

## 8. Lead Scoring & Qualification

**Use Case:** Automatically score and qualify leads based on behavior.

**Trigger:** When lead activity is recorded

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const leadScoring = createWorkflow({
  id: 'lead-scoring-qualification',
  name: 'Lead Scoring & Qualification',
  trigger: {
    event: 'lead.activity.recorded',
  },
  steps: async ({ event, step }) => {
    const lead = event.lead;
    const activity = event.activity;

    // Calculate score
    const score = await step.run('calculate-score', async () => {
      let points = 0;

      // Activity-based scoring
      if (activity.type === 'email_opened') points += 5;
      if (activity.type === 'link_clicked') points += 10;
      if (activity.type === 'demo_requested') points += 50;
      if (activity.type === 'pricing_viewed') points += 25;

      // Company size scoring
      if (lead.companySize > 100) points += 20;
      if (lead.companySize > 500) points += 30;

      // Industry scoring
      if (['Technology', 'Finance'].includes(lead.industry)) {
        points += 15;
      }

      return points;
    });

    // Update lead score
    await step.webhook('update-score', {
      url: `${process.env.API_URL}/leads/${lead.id}/score`,
      method: 'PATCH',
      body: { score },
    });

    // Qualify if score is high
    if (score >= 70) {
      await step.sendNotification('qualified-lead', {
        message: `🎯 Qualified lead: ${lead.name} (score: ${score})`,
        channel: 'sales',
        priority: 'HIGH',
      });

      await step.createTask('contact-qualified-lead', {
        title: `Contact ${lead.name} - Qualified Lead`,
        description: `Lead score: ${score}. Recent activity: ${activity.type}`,
        priority: 'HIGH',
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
    }

    return { success: true, score, qualified: score >= 70 };
  },
});
```

---

## 9. Contract Renewal Reminder

**Use Case:** Remind customers about upcoming contract renewals.

**Trigger:** Scheduled daily check

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const contractRenewal = createWorkflow({
  id: 'contract-renewal-reminder',
  name: 'Contract Renewal Reminder',
  trigger: {
    schedule: '0 10 * * *', // Daily at 10 AM
  },
  steps: async ({ step }) => {
    // Find contracts expiring soon
    const expiringContracts = await step.run('find-expiring', async () => {
      // Your logic to find contracts expiring in 30 days
      return [
        { id: '1', customer: 'Acme Corp', expiryDate: '2024-02-15', value: 50000 },
        { id: '2', customer: 'Tech Inc', expiryDate: '2024-02-20', value: 75000 },
      ];
    });

    // Process each contract
    for (const contract of expiringContracts) {
      // Send reminder to customer
      await step.sendEmail(`renewal-${contract.id}`, {
        to: contract.customer.email,
        subject: 'Your contract is expiring soon',
        body: `Hi ${contract.customer.name},\n\nYour contract expires on ${contract.expiryDate}. Let's discuss renewal!`,
      });

      // Notify account manager
      await step.sendNotification(`notify-am-${contract.id}`, {
        message: `📅 Contract renewal: ${contract.customer} - $${contract.value}`,
        channel: 'account-management',
        priority: 'MEDIUM',
      });

      // Create renewal task
      await step.createTask(`renewal-task-${contract.id}`, {
        title: `Renew contract: ${contract.customer}`,
        description: `Contract value: $${contract.value}. Expires: ${contract.expiryDate}`,
        priority: 'HIGH',
        dueDate: new Date(contract.expiryDate),
      });
    }

    return { success: true, processed: expiringContracts.length };
  },
});
```

---

## 10. Failed Payment Recovery

**Use Case:** Recover failed payments with automated retry and notifications.

**Trigger:** When a payment fails

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const paymentRecovery = createWorkflow({
  id: 'failed-payment-recovery',
  name: 'Failed Payment Recovery',
  trigger: {
    event: 'payment.failed',
  },
  steps: async ({ event, step }) => {
    const payment = event.payment;
    const customer = event.customer;

    // Immediate notification to customer
    await step.sendEmail('payment-failed-notice', {
      to: customer.email,
      subject: 'Payment Failed - Action Required',
      body: `Hi ${customer.name},\n\nYour recent payment of $${payment.amount} failed. Please update your payment method.`,
    });

    // Wait 24 hours
    await step.waitFor('1 day');

    // Retry payment
    const retryResult = await step.webhook('retry-payment', {
      url: `${process.env.PAYMENT_API_URL}/payments/${payment.id}/retry`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.PAYMENT_API_KEY}`,
      },
    });

    if (retryResult.status === 'success') {
      await step.sendEmail('payment-success', {
        to: customer.email,
        subject: 'Payment Successful! ✅',
        body: `Hi ${customer.name},\n\nYour payment has been processed successfully!`,
      });
      return { success: true, recovered: true };
    }

    // Wait 3 days
    await step.waitFor('3 days');

    // Second retry
    const secondRetry = await step.webhook('retry-payment-2', {
      url: `${process.env.PAYMENT_API_URL}/payments/${payment.id}/retry`,
      method: 'POST',
    });

    if (secondRetry.status === 'failed') {
      // Escalate to billing team
      await step.sendNotification('payment-escalation', {
        message: `🚨 Payment recovery failed: ${customer.name} - $${payment.amount}`,
        channel: 'billing',
        priority: 'URGENT',
      });

      // Final notice to customer
      await step.sendEmail('final-notice', {
        to: customer.email,
        subject: 'Final Notice - Account Suspension',
        body: `Hi ${customer.name},\n\nYour account will be suspended if payment is not received within 7 days.`,
      });
    }

    return { success: true, recovered: secondRetry.status === 'success' };
  },
});
```

---

## Using These Recipes

### 1. Copy the code
Choose a recipe and copy the code to your project.

### 2. Customize
Adjust the workflow to match your specific needs:
- Change email content
- Modify timing (waitFor durations)
- Add/remove steps
- Update webhook URLs

### 3. Test locally
```bash
flowforge workflow:test recipe-name --input '{ "your": "data" }'
```

### 4. Deploy
```bash
flowforge workflow:deploy --file workflows/recipe-name.ts
```

## Need More Examples?

- Check out our [GitHub Examples](https://github.com/flowforge/examples)
- Join our [Discord Community](https://discord.gg/flowforge)
- Read the [Full Documentation](https://docs.flowforge.io)
