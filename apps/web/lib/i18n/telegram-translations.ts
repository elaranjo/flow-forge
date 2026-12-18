const telegramTranslationsBase = {
  pt: {
    telegram: {
      title: 'Telegram Bot',
      subtitle: 'Configure seu bot do Telegram para atendimento automatizado',

      form: {
        title: 'Configuração do Bot',
        description: 'Configure o token do seu bot do Telegram para começar a receber mensagens.',
        botToken: 'Token do Bot',
        botTokenPlaceholder: 'Cole o token do seu bot aqui',
        botTokenHelp: 'Formato: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz',
        saveButton: 'Salvar Configuração',
        webhookUrl: 'URL do Webhook',
        webhookStatus: 'Status do Webhook',
        active: 'Ativo',
        inactive: 'Inativo',
        tokenMasked: 'Para alterar o token, digite um novo token completo.',
      },

      actions: {
        save: 'Salvar Configuração',
        activateWebhook: 'Ativar Webhook',
        deactivateWebhook: 'Desativar Webhook',
        testConnection: 'Testar Conexão',
        cancel: 'Cancelar',
      },

      status: {
        connected: 'Conectado',
        disconnected: 'Desconectado',
        configuring: 'Configurando',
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
        saveError: 'Erro ao salvar configuração',
        webhookActivateError: 'Erro ao ativar webhook',
        webhookDeactivateError: 'Erro ao desativar webhook',
        loadError: 'Erro ao carregar configuração',
      },

      errors: {
        invalidToken: 'Token inválido',
        configNotFound: 'Configuração não encontrada',
        webhookSetupFailed: 'Falha ao configurar webhook',
        webhookDeleteFailed: 'Falha ao remover webhook',
        telegramApiError: 'Erro ao comunicar com a API do Telegram',
      },

      help: {
        howToGetToken: 'Como obter o token do bot?',
        step1: '1. Abra o Telegram e procure por @BotFather',
        step2: '2. Envie o comando /newbot',
        step3: '3. Siga as instruções para criar seu bot',
        step4: '4. Copie o token fornecido e cole aqui',
        webhookInfo: 'O webhook permite que o Telegram envie mensagens para seu sistema em tempo real.',
      },

      webhook: {
        title: 'Status do Webhook',
        status: 'Status',
        url: 'URL do Webhook',
        createdAt: 'Criado em',
        updatedAt: 'Atualizado em',
        actions: 'Ações do Webhook',
        activateDescription: 'Ative o webhook para começar a receber mensagens do Telegram.',
        deactivateDescription: 'Desative o webhook para parar de receber mensagens do Telegram.',
        activateButton: 'Ativar Webhook',
        deactivateButton: 'Desativar Webhook',
        restartButton: 'Reiniciar Webhook',
        activating: 'Ativando...',
        deactivating: 'Desativando...',
        restarting: 'Reiniciando...',
        noTokenWarning: 'Você precisa salvar um token do bot antes de ativar o webhook.',
        invalidTenant: 'ID do tenant inválido ou tenant não encontrado',
        invalidPayload: 'Payload de webhook inválido recebido',
        configNotFound: 'Configuração do Telegram não encontrada para o tenant',
        processingError: 'Erro ao processar webhook do Telegram',
        noMessage: 'Nenhuma mensagem encontrada na atualização',
      },

      messageTypes: {
        photo: '[Foto]',
        video: '[Vídeo]',
        document: '[Documento]',
        audio: '[Áudio]',
        voice: '[Mensagem de voz]',
        sticker: '[Figurinha]',
        location: '[Localização]',
        contact: '[Contato]',
        unknown: '[Mensagem não suportada]',
      },
    },
  },

  en: {
    telegram: {
      title: 'Telegram Bot',
      subtitle: 'Configure your Telegram bot for automated customer service',

      form: {
        title: 'Bot Configuration',
        description: 'Configure your Telegram bot token to start receiving messages.',
        botToken: 'Bot Token',
        botTokenPlaceholder: 'Paste your bot token here',
        botTokenHelp: 'Format: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz',
        saveButton: 'Save Configuration',
        webhookUrl: 'Webhook URL',
        webhookStatus: 'Webhook Status',
        active: 'Active',
        inactive: 'Inactive',
        tokenMasked: 'To change the token, enter a new complete token.',
      },

      actions: {
        save: 'Save Configuration',
        activateWebhook: 'Activate Webhook',
        deactivateWebhook: 'Deactivate Webhook',
        testConnection: 'Test Connection',
        cancel: 'Cancel',
      },

      status: {
        connected: 'Connected',
        disconnected: 'Disconnected',
        configuring: 'Configuring',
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
        saveError: 'Error saving configuration',
        webhookActivateError: 'Error activating webhook',
        webhookDeactivateError: 'Error deactivating webhook',
        loadError: 'Error loading configuration',
      },

      errors: {
        invalidToken: 'Invalid token',
        configNotFound: 'Configuration not found',
        webhookSetupFailed: 'Failed to setup webhook',
        webhookDeleteFailed: 'Failed to delete webhook',
        telegramApiError: 'Error communicating with Telegram API',
      },

      help: {
        howToGetToken: 'How to get the bot token?',
        step1: '1. Open Telegram and search for @BotFather',
        step2: '2. Send the command /newbot',
        step3: '3. Follow the instructions to create your bot',
        step4: '4. Copy the provided token and paste it here',
        webhookInfo: 'The webhook allows Telegram to send messages to your system in real-time.',
      },

      webhook: {
        title: 'Webhook Status',
        status: 'Status',
        url: 'Webhook URL',
        createdAt: 'Created at',
        updatedAt: 'Updated at',
        actions: 'Webhook Actions',
        activateDescription: 'Activate the webhook to start receiving messages from Telegram.',
        deactivateDescription: 'Deactivate the webhook to stop receiving messages from Telegram.',
        activateButton: 'Activate Webhook',
        deactivateButton: 'Deactivate Webhook',
        restartButton: 'Restart Webhook',
        activating: 'Activating...',
        deactivating: 'Deactivating...',
        restarting: 'Restarting...',
        noTokenWarning: 'You need to save a bot token before activating the webhook.',
        invalidTenant: 'Invalid tenant ID or tenant not found',
        invalidPayload: 'Invalid webhook payload received',
        configNotFound: 'Telegram configuration not found for tenant',
        processingError: 'Error processing Telegram webhook',
        noMessage: 'No message found in update',
      },

      messageTypes: {
        photo: '[Photo]',
        video: '[Video]',
        document: '[Document]',
        audio: '[Audio]',
        voice: '[Voice message]',
        sticker: '[Sticker]',
        location: '[Location]',
        contact: '[Contact]',
        unknown: '[Unsupported message]',
      },
    },
  },
};

export const telegramTranslations = {
  ...telegramTranslationsBase,
  es: telegramTranslationsBase.en,
};
