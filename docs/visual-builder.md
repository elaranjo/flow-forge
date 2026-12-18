# Visual Workflow Builder

## 🎨 Overview

The Visual Workflow Builder is FlowForge's **game-changing feature** that sets it apart from competitors like Camunda, n8n, and Zapier. It provides a **bi-directional sync** between visual canvas and TypeScript code, allowing developers to work in their preferred mode.

## 🚀 Key Features

### 1. Visual Canvas (React Flow)
- **Drag-and-drop** nodes from palette
- **Visual connections** between steps
- **Zoom/pan** controls for large workflows
- **MiniMap** for navigation
- **Real-time** node selection and editing

### 2. Node Library (15+ Nodes)

#### CRM Actions (7 nodes)
- **Create Lead** - Add new leads to CRM
- **Update Lead** - Modify lead status and notes
- **Create Deal** - Create sales opportunities
- **Update Deal** - Update deal status and value
- **Create Task** - Schedule follow-up tasks
- **Send Email** - Send transactional emails
- **Send Notification** - Push notifications

#### Logic (3 nodes)
- **If/Else** - Conditional branching
- **Switch** - Multiple condition branches
- **Loop** - Iterate over collections

#### Wait (2 nodes)
- **Delay** - Time-based delays (e.g., "3 days")
- **Wait for Event** - Wait for external events

#### Integrations (2 nodes)
- **Webhook** - Call external APIs
- **Slack** - Send Slack messages

### 3. Bi-directional Sync ⭐ **DIFERENCIAL CRÍTICO**

#### Visual → Code (Automatic)
Every change in the visual canvas is **instantly converted** to TypeScript code:

```typescript
// Generated automatically from visual canvas
export const myWorkflow = createWorkflow({
  id: 'my-workflow',
  name: 'My Workflow',
  trigger: { type: 'manual' },
  execute: async (context, step) => {
    // Step 1: Create Lead
    const lead0 = await step.run('create-lead-0', async () => {
      return await createLead({
        name: context.input.name,
        email: context.input.email,
        source: 'WEBSITE',
        tenantId: context.tenantId,
      });
    });

    // Step 2: Send Email
    await step.sendEmail({
      to: lead0.email,
      subject: 'Welcome!',
      body: 'Thanks for signing up',
    });

    return { success: true };
  },
});
```

#### Code → Visual (On-demand)
Click **"Sync to Visual"** to parse TypeScript code and generate the visual canvas:

1. Parser analyzes the code
2. Extracts workflow steps
3. Creates nodes automatically
4. Connects them in sequence
5. Updates canvas instantly

## 📖 Usage Guide

### Creating a Workflow Visually

1. **Open Visual Builder**
   - Navigate to `Workflows → Visual Builder`

2. **Add Nodes**
   - Browse node palette on the left
   - Click categories to expand (CRM, Logic, Wait, Integrations)
   - Click any node to add it to canvas

3. **Connect Nodes**
   - Drag from bottom handle of one node
   - Drop on top handle of another node
   - Creates a connection (edge)

4. **View Generated Code**
   - Click "Code" tab
   - See TypeScript code generated automatically
   - Copy/paste to your project

5. **Edit Code Directly**
   - Modify the generated code
   - Click "Sync to Visual"
   - Canvas updates automatically

### Node Configuration

Each node has configurable properties:

```typescript
// Example: Create Lead node
{
  name: 'John Doe',           // Lead name
  email: 'john@example.com',  // Email address
  phone: '+1234567890',       // Optional phone
  source: 'WEBSITE'           // Lead source
}
```

**Configuration UI** (coming soon):
- Right sidebar for selected node
- Form fields based on node type
- Real-time validation
- Preview of generated code

## 🎯 Comparison with Competitors

| Feature | FlowForge | Camunda | n8n | Zapier |
|---------|-----------|---------|-----|--------|
| **Visual Editor** | ✅ | ✅ | ✅ | ✅ |
| **Code Editor** | ✅ | ❌ | ❌ | ❌ |
| **Bi-directional Sync** | ✅ | ❌ | ❌ | ❌ |
| **TypeScript SDK** | ✅ | ❌ | ❌ | ❌ |
| **Modern UI** | ✅ | ⚠️ | ✅ | ✅ |
| **Self-hosted** | ✅ | ✅ | ✅ | ❌ |

### Why Bi-directional Sync Matters

**For Visual-First Users:**
- Start with drag-and-drop
- Export to code when needed
- Version control in Git
- Code review workflows

**For Code-First Users:**
- Write TypeScript directly
- Visualize complex workflows
- Debug visually
- Share with non-technical stakeholders

**For Teams:**
- Developers write code
- Product managers see visuals
- Everyone stays in sync
- Single source of truth

## 🔧 Technical Architecture

### Code Generator
```typescript
// lib/workflow-builder/code-generator.ts
class CodeGenerator {
  generate(nodes: WorkflowNode[], edges: WorkflowEdge[]): GeneratedCode {
    // 1. Topological sort (handle dependencies)
    // 2. Generate code for each node
    // 3. Combine into workflow
    // 4. Add imports and exports
  }
}
```

### Code Parser
```typescript
// lib/workflow-builder/code-parser.ts
class CodeParser {
  parse(code: string): ParseResult {
    // 1. Tokenize TypeScript code
    // 2. Extract workflow steps
    // 3. Create node objects
    // 4. Generate edges (connections)
  }
}
```

### Monaco Editor
- **Syntax highlighting** for TypeScript
- **IntelliSense** (autocomplete)
- **Error detection** in real-time
- **Format on save**

## 📊 Workflow Examples

### Example 1: Lead Nurturing
```typescript
// Visual: 4 nodes connected in sequence
// Code: Generated automatically

export const leadNurturing = createWorkflow({
  id: 'lead-nurturing',
  name: 'Lead Nurturing Campaign',
  trigger: { type: 'event', event: 'lead.created' },
  execute: async (context, step) => {
    // Step 1: Create Lead
    const lead = await step.run('create-lead', async () => {
      return await createLead({
        name: context.input.name,
        email: context.input.email,
        source: context.input.source,
        tenantId: context.tenantId,
      });
    });

    // Step 2: Send Welcome Email
    await step.sendEmail({
      to: lead.email,
      subject: 'Welcome to FlowForge!',
      body: 'Thanks for signing up...',
    });

    // Step 3: Wait 3 Days
    await step.waitFor('3 days');

    // Step 4: Send Follow-up
    await step.sendEmail({
      to: lead.email,
      subject: 'How are you doing?',
      body: 'We wanted to check in...',
    });

    return { success: true };
  },
});
```

### Example 2: Deal Pipeline
```typescript
// Visual: 6 nodes with conditional logic
// Code: If/Else branches

export const dealPipeline = createWorkflow({
  id: 'deal-pipeline',
  name: 'Deal Pipeline Automation',
  trigger: { type: 'event', event: 'deal.created' },
  execute: async (context, step) => {
    const deal = context.input.deal;

    // Step 1: Check Deal Value
    if (deal.value > 10000) {
      // High-value deal path
      await step.sendNotification({
        message: `High-value deal: ${deal.title}`,
        channel: 'sales-alerts',
        priority: 'HIGH',
      });

      await step.createTask({
        title: 'Review high-value deal',
        priority: 'HIGH',
        tenantId: context.tenantId,
      });
    } else {
      // Standard deal path
      await step.sendEmail({
        to: 'sales@company.com',
        subject: 'New deal created',
        body: `Deal: ${deal.title}`,
      });
    }

    return { success: true };
  },
});
```

## 🚀 Roadmap

### Phase 1 (Current) ✅
- [x] Visual canvas with React Flow
- [x] 15+ node types
- [x] Code generator (Visual → Code)
- [x] Code parser (Code → Visual)
- [x] Monaco editor integration

### Phase 2 (Next Sprint)
- [ ] Node configuration panel
- [ ] Advanced node types (API calls, database queries)
- [ ] Workflow templates
- [ ] Version history
- [ ] Collaborative editing

### Phase 3 (Future)
- [ ] AI-powered workflow suggestions
- [ ] Visual debugging
- [ ] Performance profiling
- [ ] A/B testing workflows
- [ ] Workflow marketplace integration

## 🎓 Best Practices

### 1. Start Simple
- Begin with 3-5 nodes
- Test each step individually
- Add complexity gradually

### 2. Use Descriptive Names
```typescript
// Good
const newLead = await createLead(...)
const welcomeEmail = await sendEmail(...)

// Bad
const x = await createLead(...)
const y = await sendEmail(...)
```

### 3. Handle Errors
```typescript
try {
  const lead = await step.run('create-lead', async () => {
    return await createLead({ ... });
  });
} catch (error) {
  await step.sendNotification({
    message: `Lead creation failed: ${error.message}`,
    channel: 'errors',
  });
}
```

### 4. Version Control
- Commit generated code to Git
- Use branches for experiments
- Code review before production

### 5. Test Thoroughly
- Use workflow testing API
- Test edge cases
- Monitor execution logs

## 📚 Related Documentation

- [Quick Start Guide](./quick-start.md)
- [SDK Reference](../packages/sdk/README.md)
- [Workflow Recipes](./recipes.md)
- [CLI Documentation](../packages/cli/README.md)

## 💡 Support

Need help? Reach out:
- **Documentation**: https://docs.flowforge.dev
- **GitHub Issues**: https://github.com/flowforge/flowforge/issues
- **Discord**: https://discord.gg/flowforge
- **Email**: support@flowforge.dev

---

**Built with ❤️ by the FlowForge team**
