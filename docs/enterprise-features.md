# 🏢 Enterprise Features

**Funcionalidades enterprise para justificar pricing de $500-2K/mês**

---

## 📋 Visão Geral

FlowForge Enterprise oferece recursos avançados de segurança, compliance, personalização e controle de acesso para organizações que exigem o mais alto nível de governança e customização.

**4 Pilares Enterprise:**
1. **Advanced RBAC** 🔐 - Controle de acesso granular
2. **Audit Logs** 📊 - Rastreabilidade completa
3. **White-label** 🎨 - Personalização total da marca
4. **SSO/SAML** 🔑 - Single Sign-On corporativo

---

## 🔐 1. Advanced RBAC (Role-Based Access Control)

### **O Que É**
Sistema de permissões em múltiplos níveis: global (role-based) + resource-level (pipeline, workflow, dashboard).

### **Níveis de Permissão**

#### **A. Roles Globais** (Já implementado)
| Role | Descrição | Permissões |
|------|-----------|------------|
| **ROOT** | Super admin | Todas |
| **ADMIN** | Administrador | Todas exceto admin panel |
| **MANAGER** | Gerente | CRM + Workflows (sem settings) |
| **MEMBER** | Membro | Criar/editar próprios itens |
| **VIEWER** | Visualizador | Somente leitura |

#### **B. Resource-Level Permissions** (Novo)
Controle granular por recurso individual:

**Tipos de Recursos:**
- `PIPELINE` - Pipelines de vendas
- `WORKFLOW` - Workflows de automação
- `DASHBOARD` - Dashboards customizados
- `REPORT` - Relatórios

**Permissões por Recurso:**
- `VIEW` - Visualizar
- `EDIT` - Editar
- `DELETE` - Deletar
- `EXECUTE` - Executar (workflows)
- `MANAGE` - Gerenciar permissões

### **Casos de Uso**

#### **Caso 1: Pipeline Restrito**
```typescript
// Apenas time de vendas pode ver pipeline "Enterprise Deals"
await trpc.rbac.grantPermission.mutate({
  resourceType: 'PIPELINE',
  resourceId: 'pipeline_enterprise',
  userGroupId: 'group_sales_team',
  permission: 'VIEW'
});
```

#### **Caso 2: Workflow Sensível**
```typescript
// Apenas gerentes podem executar workflow de aprovação financeira
await trpc.rbac.grantPermission.mutate({
  resourceType: 'WORKFLOW',
  resourceId: 'workflow_financial_approval',
  userId: 'user_manager_123',
  permission: 'EXECUTE'
});
```

#### **Caso 3: Dashboard Executivo**
```typescript
// Apenas C-level pode ver dashboard executivo
await trpc.rbac.grantPermission.mutate({
  resourceType: 'DASHBOARD',
  resourceId: 'dashboard_executive',
  userGroupId: 'group_c_level',
  permission: 'VIEW'
});
```

### **API Endpoints**

```typescript
// Conceder permissão
trpc.rbac.grantPermission.mutate({
  resourceType, resourceId, userId?, userGroupId?, permission
})

// Revogar permissão
trpc.rbac.revokePermission.mutate({
  resourceType, resourceId, userId?, userGroupId?, permission
})

// Verificar permissão
trpc.rbac.checkPermission.query({
  resourceType, resourceId, permission
})

// Listar permissões de um recurso
trpc.rbac.getResourcePermissions.query({
  resourceType, resourceId
})

// Listar permissões do usuário
trpc.rbac.getUserPermissions.query()
```

---

## 📊 2. Audit Logs

### **O Que É**
Sistema completo de auditoria que registra **todas** as ações realizadas no sistema para compliance e rastreabilidade.

### **O Que É Logado**
- ✅ Todas operações CRUD (Create, Read, Update, Delete)
- ✅ Execuções de workflows
- ✅ Mudanças de permissões
- ✅ Login/logout de usuários
- ✅ Exportações de dados
- ✅ Mudanças de configurações

### **Informações Capturadas**
```typescript
{
  timestamp: Date,
  userId: string,
  action: string,           // CREATE_LEAD, UPDATE_DEAL, DELETE_WORKFLOW, etc.
  entityType: string,       // LEAD, DEAL, WORKFLOW, USER, etc.
  entityId: string,
  metadata: {
    oldValues?: any,
    newValues?: any,
    reason?: string
  },
  ipAddress: string,
  userAgent: string
}
```

### **Casos de Uso**

#### **Caso 1: Compliance Audit**
```typescript
// Exportar todos os logs dos últimos 90 dias para auditoria
const { csv } = await trpc.auditLogs.export.mutate({
  startDate: new Date('2026-01-01'),
  endDate: new Date('2026-03-31')
});
```

#### **Caso 2: Investigar Mudança**
```typescript
// Quem deletou o lead X?
const logs = await trpc.auditLogs.query.query({
  action: 'DELETE',
  entityType: 'LEAD',
  entityId: 'lead_123'
});
```

#### **Caso 3: Atividade de Usuário**
```typescript
// O que o usuário Y fez hoje?
const logs = await trpc.auditLogs.query.query({
  userId: 'user_456',
  startDate: new Date('2026-01-12T00:00:00Z'),
  endDate: new Date('2026-01-12T23:59:59Z')
});
```

#### **Caso 4: Estatísticas**
```typescript
// Ações mais comuns nos últimos 30 dias
const stats = await trpc.auditLogs.getStats.query({
  days: 30
});
// Retorna: { actionsByType, topUsers, period }
```

### **API Endpoints**

```typescript
// Consultar logs
trpc.auditLogs.query.query({
  userId?, action?, entityType?, startDate?, endDate?, limit?, offset?
})

// Exportar para CSV (compliance)
trpc.auditLogs.export.mutate({
  userId?, action?, entityType?, startDate?, endDate?
})

// Estatísticas
trpc.auditLogs.getStats.query({
  days?
})
```

### **Retenção de Dados**
- **ESSENTIAL:** 30 dias
- **PRO:** 90 dias
- **ENTERPRISE:** Ilimitado

---

## 🎨 3. White-label

### **O Que É**
Personalização completa da interface para refletir a marca da empresa cliente.

### **Customizações Disponíveis**

#### **A. Branding Visual**
- ✅ Logo customizado
- ✅ Favicon
- ✅ Cores primárias e secundárias
- ✅ CSS customizado
- ✅ Tema (light/dark)

#### **B. Custom Domain**
- ✅ Domínio próprio (crm.empresa.com)
- ✅ Verificação DNS
- ✅ SSL automático
- ✅ Múltiplos domínios

### **Casos de Uso**

#### **Caso 1: Branding Completo**
```typescript
// Aplicar identidade visual da empresa
await trpc.whiteLabel.updateBranding.mutate({
  logoUrl: 'https://empresa.com/logo.png',
  faviconUrl: 'https://empresa.com/favicon.ico',
  primaryColor: '#0066CC',
  secondaryColor: '#FF6600',
  customCss: `
    .header { font-family: 'Corporate Sans', sans-serif; }
    .button-primary { border-radius: 0; }
  `
});
```

#### **Caso 2: Custom Domain**
```typescript
// 1. Adicionar domínio
const { verificationToken } = await trpc.whiteLabel.addCustomDomain.mutate({
  domain: 'crm.empresa.com'
});

// 2. Cliente adiciona TXT record no DNS:
// Name: _flowforge-verification
// Value: [verificationToken]

// 3. Verificar domínio
await trpc.whiteLabel.verifyCustomDomain.mutate({
  domain: 'crm.empresa.com'
});

// 4. Domínio ativo com SSL automático!
```

### **API Endpoints**

```typescript
// Branding
trpc.whiteLabel.updateBranding.mutate({
  logoUrl?, faviconUrl?, primaryColor?, secondaryColor?, customCss?
})
trpc.whiteLabel.getBranding.query()

// Custom Domain
trpc.whiteLabel.addCustomDomain.mutate({ domain })
trpc.whiteLabel.verifyCustomDomain.mutate({ domain })
trpc.whiteLabel.removeCustomDomain.mutate({ domain })
trpc.whiteLabel.getCustomDomains.query()
```

---

## 🔑 4. SSO/SAML

### **O Que É**
Single Sign-On corporativo integrado com provedores de identidade enterprise.

### **Provedores Suportados**
- ✅ **SAML 2.0** (genérico)
- ✅ **Okta**
- ✅ **Azure AD (Microsoft)**
- ✅ **Google Workspace**
- ✅ **OneLogin**

### **Benefícios**
- ✅ Login único para todos os sistemas
- ✅ Gerenciamento centralizado de usuários
- ✅ Provisionamento/desprovisionamento automático
- ✅ MFA (Multi-Factor Authentication) do provedor
- ✅ Compliance com políticas de segurança corporativas

### **Configuração**

#### **Passo 1: Habilitar SSO**
```typescript
await trpc.whiteLabel.updateSSOSettings.mutate({
  enabled: true,
  provider: 'OKTA',
  config: {
    entityId: 'https://empresa.okta.com',
    ssoUrl: 'https://empresa.okta.com/app/flowforge/sso/saml',
    certificate: '-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----'
  }
});
```

#### **Passo 2: Configurar no Provedor**
No Okta/Azure AD, adicionar FlowForge como aplicação SAML:
- **ACS URL:** `https://flowforge.com/auth/saml/callback`
- **Entity ID:** `https://flowforge.com`
- **Attributes:** email, name, groups

#### **Passo 3: Testar**
Usuários podem fazer login via SSO:
```
https://flowforge.com/auth/sso/empresa
```

### **Provisionamento Automático (SCIM)**
```typescript
// Usuários são criados/atualizados/desativados automaticamente
// quando mudanças ocorrem no provedor de identidade
```

### **API Endpoints**

```typescript
// SSO Settings
trpc.whiteLabel.updateSSOSettings.mutate({
  enabled, provider?, config?
})
trpc.whiteLabel.getSSOSettings.query()
```

---

## 💰 Pricing Justification

### **Por Que $500-2K/mês?**

| Feature | Valor para Enterprise | Economia/ROI |
|---------|----------------------|--------------|
| **RBAC Avançado** | Segurança + Compliance | Evita vazamentos de dados ($$$) |
| **Audit Logs** | Compliance regulatório | Evita multas (LGPD, SOC2) |
| **White-label** | Marca própria | Valor percebido pelo cliente |
| **SSO/SAML** | Segurança + UX | Reduz tickets de suporte |
| **Custom Domain** | Profissionalismo | Aumenta confiança |
| **Suporte Premium** | SLA 99.9% | Minimiza downtime |

### **Comparação de Planos**

| Feature | ESSENTIAL | PRO | ENTERPRISE |
|---------|-----------|-----|------------|
| **Usuários** | 5 | 25 | Ilimitado |
| **RBAC Global** | ✅ | ✅ | ✅ |
| **RBAC Resource-level** | ❌ | ❌ | ✅ |
| **Audit Logs** | 30 dias | 90 dias | Ilimitado |
| **White-label** | ❌ | ❌ | ✅ |
| **Custom Domain** | ❌ | ❌ | ✅ |
| **SSO/SAML** | ❌ | ❌ | ✅ |
| **Suporte** | Email | Priority | Dedicated |
| **SLA** | - | 99% | 99.9% |
| **Preço** | $49/mês | $199/mês | $500-2K/mês |

---

## 🚀 Implementação

### **Backend**
```typescript
// Módulos criados:
- AuditLogsModule (audit-logs.service.ts, audit-logs.router.ts)
- RbacModule (rbac.service.ts, rbac.router.ts)
- WhiteLabelModule (white-label.service.ts, white-label.router.ts)
```

### **Database Schema**
```sql
-- Audit Logs
CREATE TABLE "AuditLog" (...)

-- Resource Permissions
CREATE TABLE "ResourcePermission" (...)

-- White-label (extend Tenant)
ALTER TABLE "Tenant" ADD COLUMN "primaryColor" TEXT;
ALTER TABLE "Tenant" ADD COLUMN "ssoEnabled" BOOLEAN;
...
```

### **Frontend (TODO)**
- Settings → Enterprise → RBAC
- Settings → Enterprise → Audit Logs
- Settings → Enterprise → Branding
- Settings → Enterprise → SSO

---

## 📊 Métricas de Sucesso

**KPIs para Enterprise:**
- ✅ Tempo de onboarding < 1 dia
- ✅ Uptime > 99.9%
- ✅ Tempo de resposta suporte < 2h
- ✅ Compliance: SOC2, LGPD, GDPR
- ✅ Satisfação cliente > 4.5/5

---

## 🎯 Próximos Passos

1. **Implementar** UI para Enterprise Features
2. **Testar** RBAC com casos reais
3. **Documentar** processo de onboarding enterprise
4. **Obter** certificações (SOC2, ISO 27001)
5. **Criar** materiais de vendas enterprise

**FlowForge Enterprise:** Pronto para competir com Salesforce, HubSpot e Pipedrive no segmento enterprise! 🏆
