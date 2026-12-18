# 🎯 Smart Triggers - Automação Inteligente

**Sistema de triggers comportamentais, lead scoring automático e detecção de anomalias**

---

## 📋 Visão Geral

Smart Triggers é um sistema de automação inteligente que monitora comportamentos, pontua leads automaticamente e detecta anomalias em métricas de negócio.

**3 Funcionalidades Principais:**
1. **Lead Scoring Automático** 🎯 - Pontuação inteligente de leads
2. **Behavioral Triggers** 🔔 - Detecção de padrões de comportamento
3. **Anomaly Detection** 📊 - Identificação de anomalias em métricas

---

## 🎯 Lead Scoring Automático

### **O Que Faz**
Calcula automaticamente a pontuação de um lead baseado em múltiplos fatores.

### **Fatores de Pontuação**

| Fator | Peso | Pontos Máximos |
|-------|------|----------------|
| Email fornecido | 20% | 20 |
| Empresa associada | 30% | 30 |
| Score existente | 25% | 25 |
| Status do lead | 15% | 15 |
| Recência | 10% | 10 |

**Total:** 100 pontos

### **Classificação**
- **Hot** (70-100): Lead de alta qualidade, ação imediata
- **Warm** (40-69): Lead promissor, nutrir relacionamento
- **Cold** (0-39): Lead frio, campanha automatizada

### **Exemplo de Uso**

**Request:**
```typescript
const result = await trpc.smartTriggers.scoreLeadAutomatically.mutate({
  leadId: "lead_123"
});
```

**Response:**
```json
{
  "leadId": "lead_123",
  "score": 75,
  "factors": [
    {
      "factor": "Email provided",
      "weight": 0.20,
      "value": 100,
      "contribution": 20
    },
    {
      "factor": "Company associated",
      "weight": 0.30,
      "value": 100,
      "contribution": 30
    },
    {
      "factor": "Existing lead score",
      "weight": 0.25,
      "value": 80,
      "contribution": 20
    },
    {
      "factor": "Lead status",
      "weight": 0.15,
      "value": 33,
      "contribution": 5
    },
    {
      "factor": "Lead recency",
      "weight": 0.10,
      "value": 3,
      "contribution": 0
    }
  ],
  "classification": "hot",
  "recommendations": [
    "Assign to senior sales rep immediately"
  ]
}
```

### **Workflow de Automação**

```typescript
// Trigger: Lead Created
async function onLeadCreated(leadId: string) {
  // 1. Score automático
  const scoring = await scoreLeadAutomatically({ leadId });
  
  // 2. Ação baseada na classificação
  if (scoring.classification === 'hot') {
    await assignToSeniorSales(leadId);
    await sendImmediateNotification(leadId);
  } else if (scoring.classification === 'warm') {
    await addToNurtureCampaign(leadId);
    await scheduleFollowUp(leadId, '3 days');
  } else {
    await addToDripCampaign(leadId);
  }
}
```

---

## 🔔 Behavioral Triggers

### **O Que Faz**
Detecta padrões de comportamento e sugere ações baseadas em eventos recentes.

### **Tipos de Triggers**

| Trigger | Condição | Confidence | Ação Sugerida |
|---------|----------|------------|---------------|
| **High Engagement** | 3+ emails abertos + 2+ cliques | 90% | Follow-up imediato |
| **High Interest** | 5+ visitas de página | 85% | Oferecer demo |
| **Intent Signal** | 1+ formulário enviado | 95% | Resposta urgente |
| **Low Engagement** | Email aberto, sem ação | 70% | Conteúdo mais atraente |

### **Exemplo de Uso**

**Request:**
```typescript
const result = await trpc.smartTriggers.detectBehavioralTrigger.mutate({
  entityType: "lead",
  entityId: "lead_123",
  events: [
    {
      type: "email_opened",
      timestamp: new Date("2026-01-12T10:00:00Z")
    },
    {
      type: "email_opened",
      timestamp: new Date("2026-01-12T11:00:00Z")
    },
    {
      type: "email_opened",
      timestamp: new Date("2026-01-12T12:00:00Z")
    },
    {
      type: "link_clicked",
      timestamp: new Date("2026-01-12T12:05:00Z")
    },
    {
      type: "link_clicked",
      timestamp: new Date("2026-01-12T12:10:00Z")
    }
  ]
});
```

**Response:**
```json
{
  "triggered": true,
  "triggerType": "high_engagement",
  "confidence": 0.9,
  "suggestedActions": [
    "Schedule immediate follow-up call",
    "Send personalized demo invitation",
    "Assign to senior sales rep"
  ],
  "reasoning": "lead opened 3 emails and clicked 2 links in the last 24h"
}
```

### **Workflow de Automação**

```typescript
// Trigger: Event Tracked
async function onEventTracked(event: Event) {
  // Coletar eventos recentes
  const recentEvents = await getRecentEvents(event.entityId, '24h');
  
  // Detectar padrão comportamental
  const trigger = await detectBehavioralTrigger({
    entityType: event.entityType,
    entityId: event.entityId,
    events: recentEvents
  });
  
  // Executar ações sugeridas
  if (trigger.triggered && trigger.confidence > 0.8) {
    for (const action of trigger.suggestedActions) {
      await executeAction(action, event.entityId);
    }
  }
}
```

---

## 📊 Anomaly Detection

### **O Que Faz**
Identifica anomalias em métricas de negócio e sugere correções.

### **Métricas Monitoradas**

| Métrica | Valor Esperado | Threshold | Severidade |
|---------|----------------|-----------|------------|
| **Lead Conversion** | 15% | ±30% | High/Critical |
| **Deal Value** | $50,000 | ±40% | High/Critical |
| **Activity Count** | 50/dia, 300/semana | -30% | High/Critical |

### **Exemplo de Uso**

**Request:**
```typescript
const result = await trpc.smartTriggers.detectAnomalies.query({
  metricType: "lead_conversion",
  timeWindow: "week"
});
```

**Response:**
```json
{
  "anomalyDetected": true,
  "metricType": "lead_conversion",
  "currentValue": 8.5,
  "expectedValue": 15,
  "deviation": -43.33,
  "severity": "high",
  "description": "Lead conversion rate is 8.5% (expected ~15%)",
  "recommendations": [
    "Review lead qualification criteria",
    "Analyze sales process bottlenecks",
    "Provide additional sales training"
  ]
}
```

### **Workflow de Automação**

```typescript
// Trigger: Daily Metrics Check (Cron)
async function checkDailyMetrics() {
  const metrics = ['lead_conversion', 'deal_value', 'activity_count'];
  
  for (const metric of metrics) {
    const anomaly = await detectAnomalies({
      metricType: metric,
      timeWindow: 'day'
    });
    
    if (anomaly.anomalyDetected && anomaly.severity === 'critical') {
      await sendAlertToManagement({
        metric: anomaly.metricType,
        description: anomaly.description,
        recommendations: anomaly.recommendations
      });
    }
  }
}
```

---

## 🚀 Casos de Uso Completos

### **Caso 1: Lead Qualification Automática**

```typescript
// Workflow: New Lead → Score → Route → Notify
async function qualifyNewLead(leadId: string) {
  // 1. Score automático
  const scoring = await scoreLeadAutomatically({ leadId });
  
  // 2. Detectar comportamento
  const events = await getLeadEvents(leadId, '7d');
  const behavior = await detectBehavioralTrigger({
    entityType: 'lead',
    entityId: leadId,
    events
  });
  
  // 3. Decisão inteligente
  if (scoring.classification === 'hot' && behavior.triggered) {
    await assignToTopSalesRep(leadId);
    await sendUrgentNotification(leadId);
    await scheduleCallWithin(leadId, '1 hour');
  } else if (scoring.classification === 'warm') {
    await addToNurtureCampaign(leadId);
    await sendPersonalizedEmail(leadId);
  } else {
    await addToAutomatedDrip(leadId);
  }
}
```

---

### **Caso 2: Monitoramento Proativo de Performance**

```typescript
// Cron: Every 6 hours
async function monitorPerformance() {
  // Detectar anomalias
  const conversionAnomaly = await detectAnomalies({
    metricType: 'lead_conversion',
    timeWindow: 'week'
  });
  
  const dealValueAnomaly = await detectAnomalies({
    metricType: 'deal_value',
    timeWindow: 'week'
  });
  
  // Alertas críticos
  if (conversionAnomaly.severity === 'critical') {
    await notifyManagement({
      title: 'Critical: Lead Conversion Drop',
      description: conversionAnomaly.description,
      recommendations: conversionAnomaly.recommendations
    });
  }
  
  if (dealValueAnomaly.severity === 'critical') {
    await notifyManagement({
      title: 'Critical: Deal Value Anomaly',
      description: dealValueAnomaly.description,
      recommendations: dealValueAnomaly.recommendations
    });
  }
}
```

---

### **Caso 3: Re-engagement Automático**

```typescript
// Trigger: Low Engagement Detected
async function reEngageLead(leadId: string) {
  const events = await getLeadEvents(leadId, '24h');
  
  const behavior = await detectBehavioralTrigger({
    entityType: 'lead',
    entityId: leadId,
    events
  });
  
  if (behavior.triggerType === 'low_engagement') {
    // Tentar canal diferente
    await sendSMSMessage(leadId);
    
    // Conteúdo mais atraente
    await sendVideoDemo(leadId);
    
    // Oferta especial
    await sendLimitedTimeOffer(leadId);
  }
}
```

---

## 📈 Integração com Workflows

### **Node: Smart Trigger**

```json
{
  "type": "smartTrigger",
  "config": {
    "triggerType": "lead_scoring",
    "action": "auto_route",
    "thresholds": {
      "hot": 70,
      "warm": 40
    }
  }
}
```

### **Node: Anomaly Alert**

```json
{
  "type": "anomalyAlert",
  "config": {
    "metrics": ["lead_conversion", "deal_value"],
    "severity": "high",
    "notifyChannels": ["email", "slack"]
  }
}
```

---

## 🔧 Configuração

### **Variáveis de Ambiente**

Nenhuma configuração adicional necessária. Smart Triggers usa o Prisma existente.

### **Permissões**

Smart Triggers requer permissão `crm` (incluído no `crmProtectedProcedure`).

---

## 💡 Best Practices

### **Lead Scoring**
- ✅ Execute scoring ao criar/atualizar lead
- ✅ Re-score periodicamente (ex: semanalmente)
- ✅ Ajuste pesos baseado em conversões reais
- ❌ Não confie apenas no score, combine com comportamento

### **Behavioral Triggers**
- ✅ Monitore eventos em tempo real
- ✅ Configure janela de 24h para detecção
- ✅ Aja rapidamente em high-confidence triggers
- ❌ Não ignore triggers de baixa confiança, investigue

### **Anomaly Detection**
- ✅ Execute checks diários/semanais
- ✅ Alerte gestão em anomalias críticas
- ✅ Documente causas de anomalias
- ❌ Não ignore anomalias recorrentes

---

## 📊 Comparação com Bika.ai

| Feature | FlowForge | Bika.ai |
|---------|-----------|---------|
| **Lead Scoring** | ✅ Automático + Customizável | ⚠️ Manual |
| **Behavioral Triggers** | ✅ 4 tipos + Real-time | ⚠️ Limitado |
| **Anomaly Detection** | ✅ 3 métricas + Alertas | ❌ Não disponível |
| **Integração Workflows** | ✅ Nativa | ⚠️ Limitada |
| **Customização** | ✅ Total | ⚠️ Parcial |

---

## 🎯 Próximos Passos

1. **Use** Smart Triggers em seus workflows
2. **Monitore** métricas e ajuste thresholds
3. **Customize** fatores de scoring para seu negócio
4. **Automatize** ações baseadas em triggers

**Dúvidas?** Consulte a [documentação de AI Features](./ai-features.md) 🚀
