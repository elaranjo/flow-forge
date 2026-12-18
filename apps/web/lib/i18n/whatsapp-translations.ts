const whatsappTranslationsBase = {
  pt: {
    whatsapp: {
      title: 'WhatsApp',
      subtitle: 'Configure sua integração com WhatsApp (Twilio)',

      form: {
        title: 'Configuração do WhatsApp',
        description:
          'Configure as credenciais do Twilio WhatsApp para começar a receber e enviar mensagens.',
        accountSid: 'Account SID',
        accountSidPlaceholder: 'Ex: ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
        accountSidHelp: 'Encontre no Twilio Console > Account Info.',
        authToken: 'Auth Token',
        authTokenPlaceholder: 'Cole o Auth Token aqui',
        authTokenHelp: 'Token secreto do Twilio (guarde com segurança).',
        fromNumber: 'From (WhatsApp)',
        fromNumberPlaceholder: 'Ex: whatsapp:+14155238886',
        fromNumberHelp: 'No Sandbox normalmente é whatsapp:+14155238886.',
        saveButton: 'Salvar Configuração',
        tokenMasked: 'Para alterar o token, cole um novo token completo.',
      },

      status: {
        active: 'Ativo',
        inactive: 'Inativo',
        webhookActive: 'Webhook ativo e recebendo mensagens',
        webhookInactive: 'Webhook inativo',
        receivingMessages: 'Recebendo mensagens em tempo real',
        notReceivingMessages: 'Não está recebendo mensagens',
      },

      messages: {
        configSaved: 'Configuração salva com sucesso',
        webhookActivated: 'Webhook ativado com sucesso',
        webhookDeactivated: 'Webhook desativado com sucesso',
      },

      webhook: {
        title: 'Status do Webhook',
        status: 'Status',
        url: 'URL do Webhook',
        createdAt: 'Criado em',
        updatedAt: 'Atualizado em',
        actions: 'Ações do Webhook',
        activateDescription: 'Ative o webhook para começar a receber mensagens do WhatsApp.',
        deactivateDescription: 'Desative o webhook para parar de receber mensagens do WhatsApp.',
        activateButton: 'Ativar Webhook',
        deactivateButton: 'Desativar Webhook',
        restartButton: 'Reiniciar Webhook',
        activating: 'Ativando...',
        deactivating: 'Desativando...',
        restarting: 'Reiniciando...',
        missingConfigWarning:
          'Você precisa salvar as credenciais (Account SID, Auth Token e From Number) antes de ativar o webhook.',
      },

      testMessage: {
        title: 'Mensagem de teste',
        description: 'Envie uma mensagem de teste via WhatsApp usando as credenciais configuradas.',
        toLabel: 'Número de destino',
        toPlaceholder: 'Ex: 5511999999999',
        textLabel: 'Texto da mensagem',
        textPlaceholder: 'Digite uma mensagem para enviar',
        sendButton: 'Enviar mensagem',
        sending: 'Enviando...',
        success: 'Mensagem enviada com sucesso',
      },
    },
  },

  en: {
    whatsapp: {
      title: 'WhatsApp',
      subtitle: 'Configure your WhatsApp integration (Twilio)',

      form: {
        title: 'WhatsApp Configuration',
        description:
          'Configure Twilio WhatsApp credentials to start receiving and sending messages.',
        accountSid: 'Account SID',
        accountSidPlaceholder: 'E.g. ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
        accountSidHelp: 'Find it in Twilio Console > Account Info.',
        authToken: 'Auth Token',
        authTokenPlaceholder: 'Paste the Auth Token here',
        authTokenHelp: 'Twilio secret token (store securely).',
        fromNumber: 'From (WhatsApp)',
        fromNumberPlaceholder: 'E.g. whatsapp:+14155238886',
        fromNumberHelp: 'In Sandbox it is usually whatsapp:+14155238886.',
        saveButton: 'Save Configuration',
        tokenMasked: 'To change the token, paste a new complete token.',
      },

      status: {
        active: 'Active',
        inactive: 'Inactive',
        webhookActive: 'Webhook active and receiving messages',
        webhookInactive: 'Webhook inactive',
        receivingMessages: 'Receiving messages in real-time',
        notReceivingMessages: 'Not receiving messages',
      },

      messages: {
        configSaved: 'Configuration saved successfully',
        webhookActivated: 'Webhook activated successfully',
        webhookDeactivated: 'Webhook deactivated successfully',
      },

      webhook: {
        title: 'Webhook Status',
        status: 'Status',
        url: 'Webhook URL',
        createdAt: 'Created at',
        updatedAt: 'Updated at',
        actions: 'Webhook Actions',
        activateDescription: 'Activate the webhook to start receiving WhatsApp messages.',
        deactivateDescription: 'Deactivate the webhook to stop receiving WhatsApp messages.',
        activateButton: 'Activate Webhook',
        deactivateButton: 'Deactivate Webhook',
        restartButton: 'Restart Webhook',
        activating: 'Activating...',
        deactivating: 'Deactivating...',
        restarting: 'Restarting...',
        missingConfigWarning:
          'You need to save credentials (Account SID, Auth Token and From Number) before activating the webhook.',
      },

      testMessage: {
        title: 'Test message',
        description: 'Send a test message via WhatsApp using the configured credentials.',
        toLabel: 'Recipient number',
        toPlaceholder: 'E.g. 15551234567',
        textLabel: 'Message text',
        textPlaceholder: 'Type a message to send',
        sendButton: 'Send message',
        sending: 'Sending...',
        success: 'Message sent successfully',
      },
    },
  },
};

export const whatsappTranslations = {
  ...whatsappTranslationsBase,
  es: whatsappTranslationsBase.en,
};
