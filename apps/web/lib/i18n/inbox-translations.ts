import type { TranslationTree } from './translations';

export const inboxTranslationsEn: TranslationTree = {
  inbox: {
    title: 'Virtual Assistant',
    subtitle: 'Manage conversations with your virtual assistant',
    loading: 'Loading...',
    filters: {
      all: 'All',
      open: 'Bot',
      pending: 'Human',
    },
    status: {
      open: 'Bot is handling',
      pending: 'Waiting for human',
      resolved: 'Resolved',
      closed: 'Closed',
    },
    conversation: {
      empty: 'No conversations found',
      noSelection: 'Select a conversation to start chatting',
      noSubject: 'No subject',
      noMessages: 'No messages in this conversation yet',
      status: 'Status',
    },
    message: {
      noContent: 'Empty message',
      bot: 'Bot message',
      human: 'Human agent message',
      client: 'Client message',
      system: 'System message',
    },
    input: {
      placeholder: 'Type a message...',
      disabled: 'This conversation is closed',
      send: 'Send',
    },
    actions: {
      switchToHuman: 'Transfer to human',
      switchToBot: 'Transfer to bot',
    },
    errors: {
      loadFailed: 'Failed to load data',
      sendFailed: 'Failed to send message',
    },
    notifications: {
      switchedToHuman: 'Conversation transferred to human agent',
      switchedToBot: 'Conversation transferred to virtual assistant',
      aiHandover: 'AI has transferred this conversation to a human agent',
    },
    realtime: {
      headerTitle: 'Inbox',
      headerSubtitle: 'View and manage conversations.',
      notifications: {
        newMessageTitle: 'New message',
        handoverTitle: 'Bot handed over a conversation',
      },
      list: {
        loading: 'Loading conversations...',
        empty: 'No conversations yet.',
        item: {
          previewFallback: 'No preview available.',
        },
      },
      panel: {
        noSelection: 'Select a conversation to view messages.',
        headerTitleFallback: 'Conversation',
        statusLabel: 'Status',
        statusUnknown: 'Unknown',
        buttons: {
          takeOver: 'Take over',
          release: 'Release',
          close: 'Close',
        },
        loading: 'Loading messages...',
        empty: 'No messages yet.',
        toasts: {
          takeOverSuccess: 'Conversation taken over',
          takeOverError: 'Failed to take over conversation',
          releaseSuccess: 'Conversation released',
          releaseError: 'Failed to release conversation',
          closeSuccess: 'Conversation closed',
          closeError: 'Failed to close conversation',
          sendError: 'Failed to send message',
          aiHandoverTitle: 'Conversation handed over to human agent',
          aiResponseErrorTitle: 'Failed to trigger AI response',
        },
        banner: {
          handover: 'The bot asked a human agent to continue this conversation.',
          assignedTo: 'Assigned to {name}.',
          reason: 'Reason: {reason}',
        },
        inputDisabledBot: 'Bot is responding automatically. Click "Take over" to reply manually.',
        inboundAssociation: {
          title: 'Review CRM match',
          description: 'This inbound WhatsApp conversation has more than one possible CRM match. Choose the right record.',
          contacts: 'Contacts',
          leads: 'Leads',
          saving: 'Saving…',
          saveError: 'Could not link this conversation',
          leadName: 'Lead name',
          leadEmail: 'Email (optional)',
          createLead: 'Create lead from conversation',
          created: 'Lead created and linked to this conversation',
          createError: 'Could not create lead',
          openLead: 'Open linked lead',
        },
      },
    },
  },
};

export const inboxTranslationsPt: TranslationTree = {
  inbox: {
    title: 'Assistente Virtual',
    subtitle: 'Gerencie conversas com seu assistente virtual',
    loading: 'Carregando...',
    filters: {
      all: 'Todos',
      open: 'Bot',
      pending: 'Humano',
    },
    status: {
      open: 'Bot está atendendo',
      pending: 'Aguardando humano',
      resolved: 'Resolvido',
      closed: 'Fechado',
    },
    conversation: {
      empty: 'Nenhuma conversa encontrada',
      noSelection: 'Selecione uma conversa para começar a conversar',
      noSubject: 'Sem assunto',
      noMessages: 'Ainda não há mensagens nesta conversa',
      status: 'Status',
    },
    message: {
      noContent: 'Mensagem vazia',
      bot: 'Mensagem do bot',
      human: 'Mensagem do atendente humano',
      client: 'Mensagem do cliente',
      system: 'Mensagem do sistema',
    },
    input: {
      placeholder: 'Digite uma mensagem...',
      disabled: 'Esta conversa está fechada',
      send: 'Enviar',
    },
    actions: {
      switchToHuman: 'Transferir para humano',
      switchToBot: 'Transferir para bot',
    },
    errors: {
      loadFailed: 'Falha ao carregar dados',
      sendFailed: 'Falha ao enviar mensagem',
    },
    notifications: {
      switchedToHuman: 'Conversa transferida para atendente humano',
      switchedToBot: 'Conversa transferida para assistente virtual',
      aiHandover: 'IA transferiu esta conversa para um atendente humano',
    },
    realtime: {
      headerTitle: 'Caixa de entrada',
      headerSubtitle: 'Veja e gerencie conversas.',
      notifications: {
        newMessageTitle: 'Nova mensagem',
        handoverTitle: 'Bot repassou uma conversa',
      },
      list: {
        loading: 'Carregando conversas...',
        empty: 'Nenhuma conversa ainda.',
        item: {
          previewFallback: 'Nenhuma prévia disponível.',
        },
      },
      panel: {
        noSelection: 'Selecione uma conversa para ver as mensagens.',
        headerTitleFallback: 'Conversa',
        statusLabel: 'Status',
        statusUnknown: 'Desconhecido',
        buttons: {
          takeOver: 'Assumir',
          release: 'Liberar',
          close: 'Encerrar',
        },
        loading: 'Carregando mensagens...',
        empty: 'Ainda não há mensagens.',
        toasts: {
          takeOverSuccess: 'Conversa assumida',
          takeOverError: 'Falha ao assumir conversa',
          releaseSuccess: 'Conversa liberada',
          releaseError: 'Falha ao liberar conversa',
          closeSuccess: 'Conversa encerrada',
          closeError: 'Falha ao encerrar conversa',
          sendError: 'Falha ao enviar mensagem',
          aiHandoverTitle: 'Conversa transferida para atendente humano',
          aiResponseErrorTitle: 'Falha ao acionar resposta da IA',
        },
        banner: {
          handover: 'O bot pediu para um atendente humano continuar esta conversa.',
          assignedTo: 'Atribuída para {name}.',
          reason: 'Motivo: {reason}',
        },
        inputDisabledBot: 'O bot está respondendo automaticamente. Clique em "Assumir" para responder manualmente.',
        inboundAssociation: {
          title: 'Revise o vínculo com o CRM',
          description: 'Esta conversa inbound do WhatsApp corresponde a mais de um registro possível. Escolha o registro correto.',
          contacts: 'Contatos',
          leads: 'Leads',
          saving: 'Salvando…',
          saveError: 'Não foi possível vincular esta conversa',
          leadName: 'Nome do lead',
          leadEmail: 'E-mail (opcional)',
          createLead: 'Criar lead desta conversa',
          created: 'Lead criado e vinculado a esta conversa',
          createError: 'Não foi possível criar o lead',
          openLead: 'Abrir lead vinculado',
        },
      },
    },
  },
};

export const inboxTranslationsEs: TranslationTree = inboxTranslationsEn;
