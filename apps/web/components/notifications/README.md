# Sistema de Notificações Push

## 📋 Visão Geral

Sistema completo de notificações com suporte a **Push Notifications** do navegador.

## ✨ Features Implementadas

### 1. **Notificações In-App**
- ✅ Painel dropdown com lista de notificações
- ✅ Badge com contador de não lidas
- ✅ Ícones e cores por tipo de notificação
- ✅ Formatação de tempo relativo (pt-BR)
- ✅ Marcar como lida (individual e todas)
- ✅ Auto-refresh a cada 30 segundos

### 2. **Push Notifications (Navegador)**
- ✅ Solicitação de permissão do navegador
- ✅ Notificações automáticas para novas mensagens
- ✅ Vibração no mobile (quando suportado)
- ✅ Click na notificação redireciona para ação
- ✅ Banner informativo quando permissão não concedida
- ✅ Botão para ativar notificações push

## 🎨 Tipos de Notificação

| Tipo | Ícone | Cor | Descrição |
|------|-------|-----|-----------|
| `BOOKING_CREATED` | 📅 | Verde | Novo agendamento criado |
| `BOOKING_UPDATED` | ✏️ | Azul | Agendamento atualizado |
| `BOOKING_CANCELED` | ❌ | Vermelho | Agendamento cancelado |
| `HANDOVER_REQUESTED` | 🤝 | Amarelo | Transferência solicitada |
| `HANDOVER_ACCEPTED` | ✅ | Verde | Transferência aceita |
| `HANDOVER_COMPLETED` | 🎉 | Roxo | Transferência concluída |

## 🔧 Como Usar

### Permissão de Notificações

O usuário pode ativar as notificações push de 2 formas:

1. **Banner no painel**: Aparece automaticamente quando a permissão não foi concedida
2. **Botão no header**: Ícone de sino com ondas (`BellRing`)

### Fluxo de Notificação

```
1. Evento acontece no backend
   ↓
2. Notificação criada no banco de dados
   ↓
3. Frontend faz polling (30s)
   ↓
4. Nova notificação detectada
   ↓
5. Push notification mostrada (se permissão concedida)
   ↓
6. Badge atualizado com contador
   ↓
7. Usuário clica na notificação
   ↓
8. Redireciona para ação + marca como lida
```

## 🎯 Componentes

### `NotificationPanel`
Componente principal que gerencia todo o sistema de notificações.

**Props**: Nenhuma (usa contexto global via tRPC)

**Features**:
- Dropdown com lista de notificações
- Badge com contador
- Push notifications
- Gerenciamento de permissões

### `useNotificationPermission`
Hook customizado para gerenciar permissões de notificação do navegador.

**Retorno**:
```typescript
{
  permission: "default" | "granted" | "denied"
  isSupported: boolean
  isGranted: boolean
  isDenied: boolean
  isDefault: boolean
  requestPermission: () => Promise<boolean>
  showNotification: (title: string, options?: NotificationOptions) => Notification | null
}
```

## 🔔 Push Notifications

### Suporte de Navegadores

| Navegador | Desktop | Mobile |
|-----------|---------|--------|
| Chrome | ✅ | ✅ |
| Firefox | ✅ | ✅ |
| Safari | ✅ | ✅ (iOS 16.4+) |
| Edge | ✅ | ✅ |

### Configuração

As notificações push são configuradas automaticamente com:

- **Ícone**: `/icon-192x192.png` (você precisa adicionar este arquivo)
- **Badge**: `/icon-192x192.png`
- **Vibração**: `[200, 100, 200]` (mobile)
- **Som**: Padrão do sistema
- **Interação**: Não requer (fecha automaticamente)

### Adicionar Ícone

Para que as notificações push funcionem corretamente, adicione um ícone PNG:

```bash
# Crie o diretório public se não existir
mkdir -p apps/web/public

# Adicione seu ícone (192x192px recomendado)
cp seu-icone.png apps/web/public/icon-192x192.png
```

## 🚀 Melhorias Futuras

### Curto Prazo
- [ ] Service Worker para notificações offline
- [ ] Som customizado para notificações
- [ ] Preferências de notificação por tipo
- [ ] Agrupamento de notificações similares

### Médio Prazo
- [ ] WebSocket para notificações em tempo real (sem polling)
- [ ] Página dedicada `/notifications` com histórico completo
- [ ] Filtros avançados (por tipo, data, status)
- [ ] Busca em notificações

### Longo Prazo
- [ ] Push notifications via Service Worker (funciona offline)
- [ ] Notificações agendadas
- [ ] Templates customizáveis
- [ ] Analytics de notificações

## 📱 Mobile

As notificações push funcionam perfeitamente em dispositivos móveis:

- ✅ **Android**: Chrome, Firefox, Edge
- ✅ **iOS 16.4+**: Safari (com limitações)
- ✅ **Vibração**: Suportada quando disponível
- ✅ **Som**: Padrão do sistema

## 🔒 Privacidade

- As permissões são solicitadas apenas quando o usuário interage
- Nenhuma notificação é enviada sem consentimento explícito
- O usuário pode revogar permissões a qualquer momento nas configurações do navegador

## 🐛 Troubleshooting

### Notificações não aparecem

1. Verifique se a permissão foi concedida
2. Verifique se o navegador suporta notificações
3. Verifique se as notificações não estão bloqueadas no sistema operacional
4. Verifique o console do navegador para erros

### Ícone não aparece

1. Certifique-se de que `/icon-192x192.png` existe
2. Verifique se o caminho está correto
3. Limpe o cache do navegador

### Vibração não funciona

1. Verifique se o dispositivo suporta vibração
2. Verifique se a vibração não está desativada no sistema
3. Alguns navegadores bloqueiam vibração em modo silencioso
