# Integração do Bot com Google Calendar

## Visão Geral

O bot agora pode consultar horários disponíveis e criar agendamentos diretamente no Google Calendar da empresa. A integração considera múltiplas camadas de configuração com ordem de prioridade:

### Ordem de Prioridade para Disponibilidade

1. **Service Availability Windows** (Prioridade 1)
   - Configurado em `/settings/services` para cada serviço
   - Permite definir horários específicos por dia da semana para cada serviço
   - Exemplo: "Consulta Médica" disponível Seg-Sex 09:00-18:00, Sáb 09:00-13:00

2. **Tenant Business Hours** (Prioridade 2 - Fallback)
   - Configurado em `/settings/branding` 
   - Define horários gerais de funcionamento da empresa
   - Usado quando o serviço NÃO tem availability windows configuradas
   - Exemplo: Empresa funciona Seg-Sex 08:00-18:00, Sáb 09:00-12:00

3. **Horário Padrão** (Prioridade 3 - Fallback Final)
   - 09:00-18:00 todos os dias
   - Usado apenas se nem service windows nem business hours estiverem configurados

4. **Google Calendar Events** (Validação Final)
   - Eventos já agendados no calendário são sempre respeitados
   - Slots ocupados são automaticamente excluídos da disponibilidade

## Métodos Disponíveis

### 1. `getAvailableSlotsForBot`

Consulta horários disponíveis para um serviço específico.

**Uso:**
```typescript
const availability = await this.calendarService.getAvailableSlotsForBot({
  tenantId: 'tenant_123',
  serviceId: 'service_456',
  fromDate: new Date(), // Opcional, padrão: hoje
  days: 7, // Opcional, padrão: 7 dias
});

// Retorna:
{
  serviceId: 'service_456',
  serviceName: 'Consulta Médica',
  slots: [
    {
      index: 1,
      start: Date('2024-12-04T09:00:00'),
      end: Date('2024-12-04T10:00:00'),
      resourceId: 'resource_789',
      formattedDate: 'quarta-feira, 04 de dezembro',
      formattedTime: '09:00'
    },
    // ... mais slots
  ]
}
```

**Apresentação ao usuário:**
```
Horários disponíveis para Consulta Médica:

1. quarta-feira, 04 de dezembro às 09:00
2. quarta-feira, 04 de dezembro às 10:00
3. quinta-feira, 05 de dezembro às 09:00
...

Digite o número do horário desejado.
```

### 2. `createBookingFromBot`

Cria um agendamento no Google Calendar e no banco de dados.

**Uso:**
```typescript
const booking = await this.calendarService.createBookingFromBot({
  tenantId: 'tenant_123',
  serviceId: 'service_456',
  resourceId: 'resource_789', // Do slot selecionado
  slotStart: new Date('2024-12-04T09:00:00'), // Do slot selecionado
  customerName: 'João Silva',
  customerEmail: 'joao@example.com', // Opcional
  customerPhone: '+5511999999999', // Opcional
  conversationId: 'conv_123', // ID da conversa do bot
});

// Retorna:
{
  success: true,
  bookingId: 'booking_abc',
  eventId: 'google_event_xyz', // ID do evento no Google Calendar
  start: Date('2024-12-04T09:00:00'),
  end: Date('2024-12-04T10:00:00'),
  serviceName: 'Consulta Médica',
  formattedDate: 'quarta-feira, 04 de dezembro de 2024',
  formattedTime: '09:00'
}
```

**Confirmação ao usuário:**
```
✅ Agendamento confirmado!

Serviço: Consulta Médica
Data: quarta-feira, 04 de dezembro de 2024
Horário: 09:00

Um evento foi criado no calendário e você receberá uma confirmação por email.
```

### 3. `validateBusinessHours`

Valida se um horário específico está dentro do horário de funcionamento da empresa.

**Uso:**
```typescript
const validation = await this.calendarService.validateBusinessHours({
  tenantId: 'tenant_123',
  dateTime: new Date('2024-12-04T22:00:00'),
});

// Retorna:
{
  isValid: false,
  reason: 'Este horário está fora do horário de funcionamento da empresa'
}
```

## Fluxo de Agendamento no Bot

### 1. Usuário solicita agendamento

**Usuário:** "Quero agendar uma consulta"

**Bot detecta intent:** `schedule_service`

### 2. Bot identifica o serviço

**Bot:** "Temos os seguintes serviços disponíveis:"
- Consulta Médica (60 min)
- Exame de Rotina (30 min)

**Usuário:** "Consulta médica"

### 3. Bot consulta disponibilidade

```typescript
const availability = await this.calendarService.getAvailableSlotsForBot({
  tenantId: ctx.tenantId,
  serviceId: selectedServiceId,
  fromDate: new Date(),
  days: 7,
});

// Armazenar slots no contexto da sessão
ctx.sessionContext.scheduling = {
  pendingServiceId: selectedServiceId,
  pendingServiceName: availability.serviceName,
  slots: availability.slots.map(slot => ({
    index: slot.index,
    start: slot.start.toISOString(),
    end: slot.end.toISOString(),
    resourceId: slot.resourceId,
  })),
  createdAt: new Date().toISOString(),
};
```

**Bot apresenta opções:**
```
Horários disponíveis para Consulta Médica:

1. quarta-feira, 04 de dezembro às 09:00
2. quarta-feira, 04 de dezembro às 10:00
3. quinta-feira, 05 de dezembro às 09:00
4. quinta-feira, 05 de dezembro às 14:00
5. sexta-feira, 06 de dezembro às 09:00

Digite o número do horário desejado (1-5).
```

### 4. Usuário seleciona horário

**Usuário:** "2"

### 5. Bot confirma dados

**Bot:** "Confirme seus dados para o agendamento:"
- Nome: João Silva
- Telefone: (11) 99999-9999
- Serviço: Consulta Médica
- Data/Hora: quarta-feira, 04 de dezembro às 10:00

Digite "confirmar" para finalizar ou "cancelar" para desistir.

### 6. Usuário confirma

**Usuário:** "confirmar"

### 7. Bot cria o agendamento

```typescript
const selectedSlot = ctx.sessionContext.scheduling.slots.find(
  s => s.index === selectedIndex
);

const booking = await this.calendarService.createBookingFromBot({
  tenantId: ctx.tenantId,
  serviceId: ctx.sessionContext.scheduling.pendingServiceId,
  resourceId: selectedSlot.resourceId,
  slotStart: new Date(selectedSlot.start),
  customerName: customerName,
  customerEmail: customerEmail,
  customerPhone: customerPhone,
  conversationId: ctx.conversationId,
});

// Limpar contexto de agendamento
delete ctx.sessionContext.scheduling;
```

**Bot confirma:**
```
✅ Agendamento confirmado!

Serviço: Consulta Médica
Data: quarta-feira, 04 de dezembro de 2024
Horário: 10:00

Seu agendamento foi salvo no calendário. Você receberá uma confirmação por email em breve.

Posso ajudar com mais alguma coisa?
```

## Exemplos de Cenários de Priorização

### Cenário 1: Serviço com Availability Windows Configuradas

**Configuração:**
- Business Hours da Empresa: Seg-Sex 08:00-18:00
- Service "Consulta Médica": Seg-Sex 09:00-17:00, Sáb 09:00-13:00

**Resultado:** O bot usará os horários do serviço (09:00-17:00 e Sáb 09:00-13:00), ignorando os business hours gerais.

### Cenário 2: Serviço SEM Availability Windows

**Configuração:**
- Business Hours da Empresa: Seg-Sex 08:00-18:00, Sáb 09:00-12:00
- Service "Atendimento Geral": Sem availability windows configuradas

**Resultado:** O bot usará os business hours da empresa (08:00-18:00 e Sáb 09:00-12:00).

### Cenário 3: Nada Configurado

**Configuração:**
- Business Hours: Não configurado
- Service: Sem availability windows

**Resultado:** O bot usará o horário padrão (09:00-18:00 todos os dias).

### Cenário 4: Dia Fechado nos Business Hours

**Configuração:**
- Business Hours: Seg-Sex 08:00-18:00 (Sáb/Dom inativos)
- Service: Sem availability windows

**Resultado:** Sábado e domingo não terão slots disponíveis, mesmo que o Google Calendar esteja livre.

## Validações Importantes

### 1. Business Hours

Antes de permitir qualquer agendamento, o sistema valida automaticamente:
- O dia da semana está ativo nos business hours
- O horário está dentro dos intervalos configurados

Se `businessHours` não estiver configurado no tenant, todos os horários são permitidos.

### 2. Service Availability Windows

Cada serviço pode ter janelas de disponibilidade específicas que sobrescrevem os business hours:
- Segunda a Sexta: 09:00-18:00
- Sábado: 09:00-13:00
- Domingo: Fechado

### 3. Conflitos de Agenda

O sistema verifica automaticamente:
- Eventos já agendados no Google Calendar
- Bookings existentes no banco de dados
- Capacidade do recurso (profissional/sala)

## Tratamento de Erros

### Serviço não encontrado
```typescript
try {
  const availability = await this.calendarService.getAvailableSlotsForBot(...);
} catch (error) {
  if (error.code === 'NOT_FOUND') {
    return "Desculpe, este serviço não está mais disponível.";
  }
}
```

### Sem horários disponíveis
```typescript
if (availability.slots.length === 0) {
  return "Infelizmente não há horários disponíveis nos próximos 7 dias. Gostaria de verificar datas futuras ou falar com um atendente?";
}
```

### Horário já ocupado
```typescript
try {
  const booking = await this.calendarService.createBookingFromBot(...);
} catch (error) {
  if (error.message.includes('no available slots')) {
    return "Desculpe, este horário acabou de ser reservado. Por favor, escolha outro horário da lista.";
  }
}
```

### Fora do horário de funcionamento
```typescript
const validation = await this.calendarService.validateBusinessHours({
  tenantId,
  dateTime: requestedDateTime,
});

if (!validation.isValid) {
  return `Desculpe, ${validation.reason}. Por favor, escolha um horário dentro do nosso expediente.`;
}
```

## Próximos Passos

1. **Notificações**: Enviar email/SMS de confirmação após agendamento
2. **Lembretes**: Sistema de lembretes automáticos 24h antes
3. **Cancelamento**: Permitir que o bot cancele agendamentos
4. **Reagendamento**: Permitir mudança de horário
5. **Múltiplos recursos**: Suportar agendamento com profissionais específicos
