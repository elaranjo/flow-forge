# FlowForge Design System

Este documento detalha o Design System oficial do **FlowForge**, consolidado a partir das especificações do Open Design e implementado em `@flowforge/ui`, `apps/web` e `apps/site`.

---

## 1. Princípios Fundamentais

1. **Bordas Estritas de 3px (`rounded-[3px]` / `rounded-[2px]`)**:
   - Elementos principais (Cards, Modais, Inputs, Botões, Tabelas): `3px` (`--radius: 3px`, `--radius-md: 3px`).
   - Badges, Tags, Checkboxes, Indicadores: `2px` (`--radius-sm: 2px`).
   - Linhas finas, micro-indicadores: `1px` (`--radius-xs: 1px`).
   - **Regra:** Nenhuma pílula arbitrária (`rounded-full`) em botões, cards ou badges. `rounded-full` é reservado exclusivamente para Avatares circulares e Thumbs de switch.

2. **Espectro Cromático da Marca**:
   - **Ciano Primário**: `#0284c7` (Light) / `#04c2f8` (Dark) — Confiabilidade, controle, telecom e links.
   - **Índigo Profundo**: `#5143b7` (Light) / `#818cf8` (Dark) — Estrutura, orquestração e fluxos.
   - **Magenta Vibrante**: `#b314ba` (Light) / `#e879f9` (Dark) — Destaque, IA, automação de alta prioridade.

3. **Tipografia Técnica e Precisa**:
   - **Interface / Texto Corrido**: `Inter, system-ui, sans-serif`
   - **Telemetria, Badges, Status e Código**: `JetBrains Mono, Menlo, monospace` com `uppercase` e `tracking-[0.08em]`.

---

## 2. Paleta de Cores e Tokens

### 2.1 Tema Claro (Light Mode)

| Token | Valor Hex | Utilização |
|---|---|---|
| `--brand-primary` | `#0284c7` | Ações primárias, links ativos, foco |
| `--brand-on-primary` | `#ffffff` | Texto sobre primary |
| `--brand-secondary` | `#5143b7` | Ações de suporte, nós de orquestração |
| `--brand-on-secondary` | `#ffffff` | Texto sobre secondary |
| `--brand-accent` | `#b314ba` | Destaques de IA, triggers especiais |
| `--brand-on-accent` | `#ffffff` | Texto sobre accent |
| `--brand-background` | `#f4f6fb` | Fundo geral da aplicação |
| `--brand-surface` | `#ffffff` | Superfície de cards, modais e painéis |
| `--brand-surface-muted` | `#f4f6fb` | Superfície secundária / inputs desabilitados |
| `--brand-surface-highlight` | `#e8ecf4` | Hover states e seleções |
| `--brand-foreground` | `#0e121b` | Texto principal |
| `--brand-foreground-strong` | `#07090e` | Títulos e ênfases |
| `--brand-muted` | `#5a6578` | Rótulos secundários, legendas |
| `--brand-border` | `#dde3ed` | Bordas de componentes |
| `--brand-border-subtle` | `#ebf0f7` | Divisórias e separadores |
| `--brand-success` | `#10b981` | Sucesso / Concluído (`#ecfdf5` bg, `#065f46` text) |
| `--brand-warning` | `#f59e0b` | Alerta / Pendente (`#fffbeb` bg, `#92400e` text) |
| `--brand-danger` | `#ef4444` | Erro / Destrutivo (`#fef2f2` bg, `#991b1b` text) |

### 2.2 Tema Escuro (Dark Mode)

| Token | Valor Hex | Utilização |
|---|---|---|
| `--brand-primary` | `#04c2f8` | Ciano elétrico de alto contraste |
| `--brand-on-primary` | `#07090e` | Texto escuro sobre ciano |
| `--brand-secondary` | `#818cf8` | Índigo luminoso |
| `--brand-accent` | `#e879f9` | Magenta luminoso |
| `--brand-background` | `#07090e` | Fundo Deep Void |
| `--brand-surface` | `#0f131d` | Superfície Dark Obsidian |
| `--brand-surface-muted` | `#161c2b` | Fundo secundário / barras |
| `--brand-surface-highlight` | `#222b40` | Hover states no dark |
| `--brand-foreground` | `#e2e8f0` | Texto principal claro |
| `--brand-foreground-strong` | `#f8fafc` | Títulos brancos |
| `--brand-muted` | `#94a3b8` | Textos secundários |
| `--brand-border` | `#1e293b` | Linhas e contornos |
| `--brand-border-subtle` | `#131b2e` | Divisórias sutis |
| `--brand-success` | `#34d399` | Sucesso (`#064e3b` bg, `#a7f3d0` text) |
| `--brand-warning` | `#fbbf24` | Alerta (`#78350f` bg, `#fde68a` text) |
| `--brand-danger` | `#f87171` | Erro (`#7f1d1d` bg, `#fecaca` text) |

### 2.3 Gradientes Oficiais

- `.bg-grad-brand`: `linear-gradient(135deg, #0284c7 0%, #5143b7 50%, #b314ba 100%)` (Dark: `#04c2f8` -> `#818cf8` -> `#e879f9`)
- `.bg-grad-cyan`: `linear-gradient(135deg, #0284c7 0%, #0369a1 100%)`
- `.bg-grad-indigo`: `linear-gradient(135deg, #5143b7 0%, #3730a3 100%)`
- `.bg-grad-magenta`: `linear-gradient(135deg, #b314ba 0%, #86198f 100%)`

---

## 3. Guia de Uso de Componentes (`@flowforge/ui`)

### 3.1 Botões (`Button`)
```tsx
import { Button } from '@flowforge/ui';

// Primário (Ciano)
<Button variant="primary">Executar Fluxo</Button>

// Secundário (Índigo)
<Button variant="secondary">Orquestrar</Button>

// Destaque / IA (Magenta)
<Button variant="highlight">Gerar com IA</Button>

// Superfície / Contorno / Destrutivo
<Button variant="surface">Opções</Button>
<Button variant="outline">Cancelar</Button>
<Button variant="destructive">Excluir Registro</Button>
```

### 3.2 Badges (`Badge`)
```tsx
import { Badge } from '@flowforge/ui';

<Badge variant="cyan">EM EXECUÇÃO</Badge>
<Badge variant="indigo">ORQUESTRADO</Badge>
<Badge variant="magenta">AGENT AI</Badge>
<Badge variant="success">CONCLUÍDO</Badge>
<Badge variant="warning">PENDENTE</Badge>
<Badge variant="destructive">FALHOU</Badge>
<Badge variant="outline">RASCUNHO</Badge>
```

### 3.3 Cards (`Card`)
```tsx
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@flowforge/ui';

<Card>
  <CardHeader>
    <CardTitle>Automação de Leads</CardTitle>
    <CardDescription>Executado a cada 15 minutos</CardDescription>
  </CardHeader>
  <CardContent>
    <p>Status: Operacional</p>
  </CardContent>
  <CardFooter>
    <Button size="sm">Ver Detalhes</Button>
  </CardFooter>
</Card>
```

### 3.4 Modais / Diálogos (`Dialog`)
```tsx
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@flowforge/ui';

<Dialog>
  <DialogTrigger asChild>
    <Button>Abrir Configurações</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Configurar Gatilho</DialogTitle>
      <DialogDescription>Ajuste os parâmetros de webhook e polling.</DialogDescription>
    </DialogHeader>
    {/* Conteúdo */}
  </DialogContent>
</Dialog>
```

### 3.5 Navegação por Abas (`Tabs`)
```tsx
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@flowforge/ui';

<Tabs defaultValue="overview">
  <TabsList>
    <TabsTrigger value="overview">Visão Geral</TabsTrigger>
    <TabsTrigger value="metrics">Métricas</TabsTrigger>
    <TabsTrigger value="logs">Logs do Cluster</TabsTrigger>
  </TabsList>
  <TabsContent value="overview">
    <p>Painel de visão geral do pipeline.</p>
  </TabsContent>
  <TabsContent value="metrics">
    <p>Telemetria e métricas em tempo real.</p>
  </TabsContent>
  <TabsContent value="logs">
    <p>Histórico auditado de execuções.</p>
  </TabsContent>
</Tabs>
```

---

## 4. Testes e Garantia de Qualidade

Ao rodar testes em `@flowforge/ui` ou no monorepo:
- **Jest `--runInBand`**: Sempre execute com `pnpm --filter @flowforge/ui exec jest --runInBand` para proteger consumo de memória e CPU.
- **Cache**: Nunca desabilite o cache do Jest (`--no-cache` é proibido pelas diretrizes do projeto).
