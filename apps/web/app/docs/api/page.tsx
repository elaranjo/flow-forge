'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui/components/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@flowforge/ui/components/tabs';
import { Badge } from '@flowforge/ui/components/badge';
import { Button } from '@flowforge/ui/components/button';
import { Input } from '@flowforge/ui/components/input';
import { Label } from '@flowforge/ui/components/label';
import { Textarea } from '@flowforge/ui/components/textarea';
import { Copy, ExternalLink } from 'lucide-react';

const ApiDocsPage = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Exemplos de código para diferentes linguagens
  const examples = {
    curl: `curl -X POST https://api.flowforge.com/chat \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "message": "Olá, como posso ajudá-lo?",
    "conversationId": "conv_123",
    "clientId": "client_456"
  }'`,
  
    javascript: `// Instale o SDK: npm install @flowforge/chat-sdk
import { FlowForgeClient } from '@flowforge/chat-sdk';

const client = new FlowForgeClient({
  apiKey: 'YOUR_API_KEY',
  baseUrl: 'https://api.flowforge.com'
});

const response = await client.chat.sendMessage({
  message: 'Olá, como posso ajudá-lo?',
  conversationId: 'conv_123',
  clientId: 'client_456'
});`,

    python: `import requests

headers = {
    'Authorization': 'Bearer YOUR_API_KEY',
    'Content-Type': 'application/json'
}

data = {
    'message': 'Olá, como posso ajudá-lo?',
    'conversationId': 'conv_123',
    'clientId': 'client_456'
}

response = requests.post('https://api.flowforge.com/chat', 
                        headers=headers, 
                        json=data)

print(response.json())`,
  };

  return (
    <div className="container mx-auto py-6 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          Documentação da API
        </h1>
        <p className="text-muted-foreground mt-2">
          Documentação completa para integração com a API do FlowForge
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList variant="line">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="authentication">Autenticação</TabsTrigger>
          <TabsTrigger value="endpoints">Endpoints</TabsTrigger>
          <TabsTrigger value="sdk">SDK</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Visão Geral da API</CardTitle>
              <CardDescription>
                A API do FlowForge permite integrar nosso assistente de IA em seus sistemas
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="text-lg font-medium mb-2">Base URL</h3>
                <p className="text-sm bg-muted p-2 rounded">https://api.flowforge.com</p>
              </div>
              
              <div>
                <h3 className="text-lg font-medium mb-2">Formato</h3>
                <p className="text-sm">Todas as requisições e respostas usam JSON.</p>
              </div>
              
              <div>
                <h3 className="text-lg font-medium mb-2">Rate Limiting</h3>
                <p className="text-sm">
                  A API tem limites de taxa de 1000 requisições por minuto por chave de API.
                  Exceder esse limite resultará em um código de status 429.
                </p>
              </div>
              
              <div>
                <h3 className="text-lg font-medium mb-2">Status Codes</h3>
                <ul className="text-sm space-y-1">
                  <li><Badge variant="secondary">200</Badge> - Sucesso</li>
                  <li><Badge variant="secondary">400</Badge> - Requisição inválida</li>
                  <li><Badge variant="secondary">401</Badge> - Não autorizado</li>
                  <li><Badge variant="secondary">404</Badge> - Recurso não encontrado</li>
                  <li><Badge variant="secondary">429</Badge> - Limite de requisições excedido</li>
                  <li><Badge variant="secondary">500</Badge> - Erro interno do servidor</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="authentication" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Autenticação</CardTitle>
              <CardDescription>
                Todas as requisições para a API devem incluir um header de autorização
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="text-lg font-medium mb-2">Chaves de API</h3>
                <p className="text-sm mb-4">
                  As chaves de API são usadas para autenticar requisições à API. Você pode gerar uma chave
                  na seção de configurações do seu painel administrativo.
                </p>
                
                <div className="bg-muted p-4 rounded-lg">
                  <p className="font-mono text-sm">Authorization: Bearer YOUR_API_KEY</p>
                </div>
              </div>
              
              <div>
                <h3 className="text-lg font-medium mb-2">Exemplo de Requisição</h3>
                <div className="relative">
                  <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                    {`curl -X POST https://api.flowforge.com/chat \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"message": "Olá"}'`}
                  </pre>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="absolute top-2 right-2"
                    onClick={() => copyToClipboard('curl -X POST https://api.flowforge.com/chat \\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"message": "Olá"}\'', 'auth-example')}
                  >
                    {copiedCode === 'auth-example' ? 'Copiado!' : 'Copiar'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="endpoints" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Endpoints</CardTitle>
              <CardDescription>
                Lista de endpoints disponíveis na API
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Chat Endpoint */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="default">POST</Badge>
                  <h3 className="text-lg font-medium">/chat</h3>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  Envia uma mensagem para o assistente e recebe uma resposta
                </p>
                
                <div className="mb-4">
                  <h4 className="font-medium mb-2">Parâmetros</h4>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">message</Badge>
                      <span className="text-sm">string (obrigatório)</span>
                      <span className="text-sm text-muted-foreground">Mensagem do usuário</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">conversationId</Badge>
                      <span className="text-sm">string (opcional)</span>
                      <span className="text-sm text-muted-foreground">ID da conversa existente</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">clientId</Badge>
                      <span className="text-sm">string (obrigatório)</span>
                      <span className="text-sm text-muted-foreground">ID do cliente</span>
                    </div>
                  </div>
                </div>
                
                <div>
                  <h4 className="font-medium mb-2">Exemplo de Requisição</h4>
                  <div className="relative">
                    <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                      {`{
  "message": "Olá, como posso ajudá-lo?",
  "conversationId": "conv_123",
  "clientId": "client_456"
}`}
                    </pre>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute top-2 right-2"
                      onClick={() => copyToClipboard('{"message": "Olá, como posso ajudá-lo?", "conversationId": "conv_123", "clientId": "client_456"}', 'chat-request')}
                    >
                      {copiedCode === 'chat-request' ? 'Copiado!' : 'Copiar'}
                    </Button>
                  </div>
                </div>
              </div>
              
              {/* History Endpoint */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="secondary">GET</Badge>
                  <h3 className="text-lg font-medium">/chat/history/{'{conversationId}'}</h3>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  Recupera o histórico de uma conversa específica
                </p>
                
                <div className="mb-4">
                  <h4 className="font-medium mb-2">Parâmetros</h4>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">conversationId</Badge>
                      <span className="text-sm">string (obrigatório)</span>
                      <span className="text-sm text-muted-foreground">ID da conversa</span>
                    </div>
                  </div>
                </div>
                
                <div>
                  <h4 className="font-medium mb-2">Exemplo de Requisição</h4>
                  <div className="relative">
                    <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                      {`GET /chat/history/conv_123`}
                    </pre>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute top-2 right-2"
                      onClick={() => copyToClipboard('GET /chat/history/conv_123', 'history-request')}
                    >
                      {copiedCode === 'history-request' ? 'Copiado!' : 'Copiar'}
                    </Button>
                  </div>
                </div>
              </div>
              
              {/* Analytics Endpoint */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="secondary">GET</Badge>
                  <h3 className="text-lg font-medium">/analytics/conversations</h3>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  Recupera métricas de conversas
                </p>
                
                <div className="mb-4">
                  <h4 className="font-medium mb-2">Parâmetros</h4>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">startDate</Badge>
                      <span className="text-sm">string (opcional)</span>
                      <span className="text-sm text-muted-foreground">Data de início (YYYY-MM-DD)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">endDate</Badge>
                      <span className="text-sm">string (opcional)</span>
                      <span className="text-sm text-muted-foreground">Data de término (YYYY-MM-DD)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">clientId</Badge>
                      <span className="text-sm">string (opcional)</span>
                      <span className="text-sm text-muted-foreground">Filtrar por cliente</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sdk" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>SDKs</CardTitle>
              <CardDescription>
                SDKs oficiais para facilitar a integração com a API
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      JavaScript/Node.js
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div>
                        <Label>Instalação</Label>
                        <div className="bg-muted p-2 rounded mt-1 font-mono text-sm">
                          npm install @flowforge/chat-sdk
                        </div>
                      </div>
                      
                      <div>
                        <Label>Exemplo</Label>
                        <div className="relative">
                          <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                            {examples.javascript}
                          </pre>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="absolute top-2 right-2"
                            onClick={() => copyToClipboard(examples.javascript, 'js-sdk')}
                          >
                            {copiedCode === 'js-sdk' ? 'Copiado!' : 'Copiar'}
                          </Button>
                        </div>
                      </div>
                      
                      <Button variant="outline" className="w-full">
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Documentação Completa
                      </Button>
                    </div>
                  </CardContent>
                </Card>
                
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      Python
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div>
                        <Label>Instalação</Label>
                        <div className="bg-muted p-2 rounded mt-1 font-mono text-sm">
                          pip install flowforge-chat
                        </div>
                      </div>
                      
                      <div>
                        <Label>Exemplo</Label>
                        <div className="relative">
                          <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                            {examples.python}
                          </pre>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="absolute top-2 right-2"
                            onClick={() => copyToClipboard(examples.python, 'py-sdk')}
                          >
                            {copiedCode === 'py-sdk' ? 'Copiado!' : 'Copiar'}
                          </Button>
                        </div>
                      </div>
                      
                      <Button variant="outline" className="w-full">
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Documentação Completa
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
              
              <Card>
                <CardHeader>
                  <CardTitle>Exemplos de Código</CardTitle>
                  <CardDescription>
                    Exemplos em diferentes linguagens para os endpoints principais
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Tabs defaultValue="curl">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="curl">cURL</TabsTrigger>
                      <TabsTrigger value="javascript">JavaScript</TabsTrigger>
                      <TabsTrigger value="python">Python</TabsTrigger>
                    </TabsList>
                    <TabsContent value="curl" className="mt-4">
                      <div className="relative">
                        <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                          {examples.curl}
                        </pre>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="absolute top-2 right-2"
                          onClick={() => copyToClipboard(examples.curl, 'curl-example')}
                        >
                          {copiedCode === 'curl-example' ? 'Copiado!' : 'Copiar'}
                        </Button>
                      </div>
                    </TabsContent>
                    <TabsContent value="javascript" className="mt-4">
                      <div className="relative">
                        <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                          {examples.javascript}
                        </pre>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="absolute top-2 right-2"
                          onClick={() => copyToClipboard(examples.javascript, 'js-example')}
                        >
                          {copiedCode === 'js-example' ? 'Copiado!' : 'Copiar'}
                        </Button>
                      </div>
                    </TabsContent>
                    <TabsContent value="python" className="mt-4">
                      <div className="relative">
                        <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                          {examples.python}
                        </pre>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="absolute top-2 right-2"
                          onClick={() => copyToClipboard(examples.python, 'py-example')}
                        >
                          {copiedCode === 'py-example' ? 'Copiado!' : 'Copiar'}
                        </Button>
                      </div>
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ApiDocsPage;