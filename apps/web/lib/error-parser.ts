export interface ParsedError {
  title: string;
  description: string;
  code?: string;
  isNetworkError?: boolean;
}

const TRPC_CODE_TRANSLATIONS: Record<string, { title: string; defaultMessage: string }> = {
  UNAUTHORIZED: {
    title: 'Sessão Expirada ou Não Autenticado',
    defaultMessage: 'Por favor, realize login novamente para continuar.',
  },
  FORBIDDEN: {
    title: 'Acesso Negado',
    defaultMessage: 'Você não tem permissão para realizar esta operação.',
  },
  NOT_FOUND: {
    title: 'Recurso Não Encontrado',
    defaultMessage: 'O item solicitado não existe ou foi removido.',
  },
  CONFLICT: {
    title: 'Conflito de Dados',
    defaultMessage: 'Já existe um registro com estes dados (ex: e-mail ou slug duplicado).',
  },
  BAD_REQUEST: {
    title: 'Dados Inválidos',
    defaultMessage: 'Verifique os dados preenchidos no formulário.',
  },
  TOO_MANY_REQUESTS: {
    title: 'Muitas Requisições',
    defaultMessage: 'Limite de requisições atingido. Por favor, aguarde alguns instantes.',
  },
  TIMEOUT: {
    title: 'Tempo Limite Excedido',
    defaultMessage: 'O servidor demorou muito para responder. Tente novamente.',
  },
  INTERNAL_SERVER_ERROR: {
    title: 'Erro Interno no Servidor',
    defaultMessage: 'Ocorreu uma falha inesperada no servidor. Se persistir, contate o suporte.',
  },
};

function tryParseZodIssues(message: string): string | null {
  if (!message || (!message.includes('[{"') && !message.includes('issues'))) {
    return null;
  }

  try {
    const parsed = JSON.parse(message);
    const issues = Array.isArray(parsed) ? parsed : parsed.issues;
    if (Array.isArray(issues) && issues.length > 0) {
      return issues
        .map((issue) => {
          const field = Array.isArray(issue.path) && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
          return `${field}${issue.message}`;
        })
        .join('; ');
    }
  } catch {
    // Not valid JSON Zod issue, return null to fall back
  }

  return null;
}

export function parseApiError(error: unknown): ParsedError {
  if (!error) {
    return {
      title: 'Erro Inesperado',
      description: 'Ocorreu um erro desconhecido.',
    };
  }

  // If it's already a simple string
  if (typeof error === 'string') {
    const zodParsed = tryParseZodIssues(error);
    return {
      title: 'Erro na Operação',
      description: zodParsed || error,
    };
  }

  const err = error as Record<string, any>;

  // Check network error signatures
  const message = typeof err.message === 'string' ? err.message : '';
  const isNetwork =
    message.includes('Failed to fetch') ||
    message.includes('NetworkError') ||
    message.includes('Network request failed') ||
    message.includes('Load failed') ||
    err.name === 'NetworkError';

  if (isNetwork) {
    return {
      title: 'Falha de Conexão',
      description: 'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.',
      isNetworkError: true,
      code: 'NETWORK_ERROR',
    };
  }

  // Check for tRPC error code
  const code = (err.data?.code || err.shape?.code || err.code) as string | undefined;

  // Check if error message contains serialized Zod issues
  const zodFromMessage = tryParseZodIssues(message);
  const zodFromData =
    err.data?.zodError?.fieldErrors || err.data?.zodError?.issues
      ? JSON.stringify(err.data.zodError)
      : null;
  const zodParsed = zodFromMessage || (zodFromData ? tryParseZodIssues(zodFromData) : null);

  if (code && TRPC_CODE_TRANSLATIONS[code]) {
    const translation = TRPC_CODE_TRANSLATIONS[code];
    return {
      title: translation.title,
      description: zodParsed || message || translation.defaultMessage,
      code,
    };
  }

  // HTTP Status Code fallback
  const status = Number(err.status || err.statusCode || err.response?.status);
  if (status) {
    if (status === 401) {
      return {
        title: 'Sessão Expirada',
        description: 'Faça login novamente para continuar.',
        code: 'UNAUTHORIZED',
      };
    }
    if (status === 403) {
      return {
        title: 'Acesso Negado',
        description: 'Você não tem permissão para realizar esta ação.',
        code: 'FORBIDDEN',
      };
    }
    if (status === 404) {
      return {
        title: 'Não Encontrado',
        description: 'O item solicitado não foi encontrado.',
        code: 'NOT_FOUND',
      };
    }
    if (status === 409) {
      return {
        title: 'Conflito de Informações',
        description: message || 'Já existe um registro conflitante com estes dados.',
        code: 'CONFLICT',
      };
    }
    if (status >= 500) {
      return {
        title: 'Erro no Servidor',
        description: 'Ocorreu um erro no servidor. Tente novamente em instantes.',
        code: 'SERVER_ERROR',
      };
    }
  }

  // Generic fallback
  return {
    title: 'Erro na Requisição',
    description: zodParsed || message || 'Ocorreu uma falha ao processar sua solicitação.',
    code,
  };
}
