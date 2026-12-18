import type { TranslationTree } from './translations';

const en: TranslationTree = {
  legacy: {
    support: {
      title: 'Contact FlowForge support',
      contactLink: 'Contact support',
      description: 'Tell us what happened. You can submit a request without signing in.',
      name: 'Name',
      email: 'Email',
      signedInAs: 'Request attached to your account',
      subject: 'Subject',
      category: 'Topic',
      message: 'How can we help?',
      submit: 'Send request',
      sending: 'Sending…',
      submitted: 'Your request was recorded. Keep this protocol number to follow up.',
      protocol: 'Protocol',
      submitFailed: 'We could not register your request. Try again later.',
      rateLimited: 'Too many requests. Try again later.',
      categories: {
        access: 'Account access',
        billing: 'Billing',
        bug: 'Report a problem',
        dataRequest: 'Data request',
        integration: 'Integration',
        other: 'Other',
      },
    },
  },
};

const pt: TranslationTree = {
  legacy: {
    support: {
      title: 'Fale com o suporte FlowForge',
      contactLink: 'Precisa de ajuda? Fale com o suporte',
      description: 'Conte o que aconteceu. Você pode enviar uma solicitação sem entrar na plataforma.',
      name: 'Nome',
      email: 'E-mail',
      signedInAs: 'Solicitação vinculada à sua conta',
      subject: 'Assunto',
      category: 'Tema',
      message: 'Como podemos ajudar?',
      submit: 'Enviar solicitação',
      sending: 'Enviando…',
      submitted: 'Sua solicitação foi registrada. Guarde este protocolo para acompanhar.',
      protocol: 'Protocolo',
      submitFailed: 'Não foi possível registrar sua solicitação. Tente novamente mais tarde.',
      rateLimited: 'Muitas solicitações. Tente novamente mais tarde.',
      categories: {
        access: 'Acesso à conta',
        billing: 'Cobrança',
        bug: 'Relatar um problema',
        dataRequest: 'Solicitação de dados',
        integration: 'Integração',
        other: 'Outro',
      },
    },
  },
};

const es: TranslationTree = {
  legacy: {
    support: {
      title: 'Contacta con el soporte de FlowForge',
      contactLink: '¿Necesitas ayuda? Contacta con soporte',
      description: 'Cuéntanos qué pasó. Puedes enviar una solicitud sin iniciar sesión.',
      name: 'Nombre',
      email: 'Correo electrónico',
      signedInAs: 'Solicitud vinculada a tu cuenta',
      subject: 'Asunto',
      category: 'Tema',
      message: '¿Cómo podemos ayudarte?',
      submit: 'Enviar solicitud',
      sending: 'Enviando…',
      submitted: 'Tu solicitud fue registrada. Guarda este protocolo para darle seguimiento.',
      protocol: 'Protocolo',
      submitFailed: 'No pudimos registrar tu solicitud. Inténtalo de nuevo más tarde.',
      rateLimited: 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.',
      categories: {
        access: 'Acceso a la cuenta',
        billing: 'Facturación',
        bug: 'Informar un problema',
        dataRequest: 'Solicitud de datos',
        integration: 'Integración',
        other: 'Otro',
      },
    },
  },
};

export const legacySupportTranslations = { en, pt, es };
