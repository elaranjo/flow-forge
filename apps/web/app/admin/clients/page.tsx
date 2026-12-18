'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui/components/card';
import { Button } from '@flowforge/ui/components/button';
import { Input } from '@flowforge/ui/components/input';
import { Label } from '@flowforge/ui/components/label';
import { Textarea } from '@flowforge/ui/components/textarea';
import { Switch } from '@flowforge/ui/components/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@flowforge/ui/components/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@flowforge/ui/components/tabs';
import { Badge } from '@flowforge/ui/components/badge';
import { Separator } from '@flowforge/ui/components/separator';
import { 
  Settings, 
  Bot, 
  Mail, 
  Phone, 
  MessageSquare, 
  Users, 
  Globe,
  Palette,
  Volume2,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { usePermissions } from '@/hooks/use-permissions';
import { trpc } from '@/lib/trpc';

// Tipos para as configurações
interface ClientSettings {
  id: string;
  name: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  brandName: string;
  voiceTone: 'friendly' | 'professional' | 'enthusiastic' | 'formal';
  defaultLanguage: string;
  timezone: string;
  enabledIntegrations: {
    crm: boolean;
    whatsapp: boolean;
    email: boolean;
    support: boolean;
    slack: boolean;
  };
  escalationRules: EscalationRule[];
  welcomeMessage: string;
  awayMessage: string;
  businessHours: BusinessHour[];
}

interface EscalationRule {
  id: string;
  name: string;
  condition: 'time' | 'intent' | 'score' | 'manual';
  value: string;
  action: 'transfer' | 'notify' | 'schedule';
  target: string;
}

interface BusinessHour {
  day: string;
  open: string;
  close: string;
  enabled: boolean;
}

const AdminClientsPage = () => {
  const { isRoot } = usePermissions();
  const [settings, setSettings] = useState<ClientSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('basic');

  const { data, isPending, refetch } = trpc.admin.clients.get.useQuery(
    undefined,
    { enabled: isRoot },
  );

  const saveMutation = (trpc.admin.clients.update as any).useMutation({
    onSuccess: (updated: any) => {
      setSettings(updated);
      toast.success('Configurações salvas com sucesso!');
      refetch();
    },
    onError: (error: any) => {
      toast.error(error.message ?? 'Erro ao salvar as configurações');
    },
  });

  useEffect(() => {
    if (data) {
      setSettings(data as unknown as ClientSettings);
      setIsLoading(false);
    }
  }, [data]);

  const handleSave = () => {
    if (!settings) return;
    saveMutation.mutate(settings);
  };

  const handleIntegrationToggle = (integration: keyof ClientSettings['enabledIntegrations']) => {
    if (!settings) return;
    
    setSettings({
      ...settings,
      enabledIntegrations: {
        ...settings.enabledIntegrations,
        [integration]: !settings.enabledIntegrations[integration],
      },
    });
  };

  if (!isRoot) {
    return (
      <ProtectedRoute>
        <div className="container mx-auto py-6 px-4 text-center">
          <h1 className="text-2xl font-bold mb-2">Access Denied</h1>
          <p className="text-muted-foreground">You do not have permission to view this page.</p>
        </div>
      </ProtectedRoute>
    );
  }

  if ((isLoading || isPending) && !settings) {
    return (
      <ProtectedRoute>
        <div className="container mx-auto py-6 px-4">
          <div className="animate-pulse space-y-6">
            <div className="h-8 bg-brand-surface-muted rounded-[3px] w-1/4"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="h-64 bg-brand-surface-muted rounded-[3px]"></div>
              <div className="h-64 bg-brand-surface-muted rounded-[3px]"></div>
            </div>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  if (!settings) {
    return (
      <ProtectedRoute>
        <div className="container mx-auto py-6 px-4 text-center">
          <h1 className="text-2xl font-bold mb-2">Configurações indisponíveis</h1>
          <p className="text-muted-foreground">Não foi possível carregar as configurações do cliente.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
    <div className="container mx-auto py-6 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Settings className="h-8 w-8" />
          Configurações do Cliente
        </h1>
        <p className="text-muted-foreground mt-2">
          Configure as preferências e integrações para o cliente {settings.name}
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList variant="line">
          <TabsTrigger value="basic">
            <Globe className="h-4 w-4 mr-2" />
            Básico
          </TabsTrigger>
          <TabsTrigger value="branding">
            <Palette className="h-4 w-4 mr-2" />
            Branding
          </TabsTrigger>
          <TabsTrigger value="behavior">
            <Bot className="h-4 w-4 mr-2" />
            Comportamento
          </TabsTrigger>
          <TabsTrigger value="integrations">
            <Sparkles className="h-4 w-4 mr-2" />
            Integrações
          </TabsTrigger>
          <TabsTrigger value="rules">
            <Volume2 className="h-4 w-4 mr-2" />
            Regras
          </TabsTrigger>
        </TabsList>

        {/* Aba de Configurações Básicas */}
        <TabsContent value="basic" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Dados da Empresa</CardTitle>
              <CardDescription>
                Informações básicas sobre a empresa e configurações gerais
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="companyName">Nome da Empresa</Label>
                  <Input
                    id="companyName"
                    value={settings.name}
                    onChange={(e) => setSettings({...settings, name: e.target.value})}
                  />
                </div>
                <div>
                  <Label htmlFor="brandName">Nome da Marca</Label>
                  <Input
                    id="brandName"
                    value={settings.brandName}
                    onChange={(e) => setSettings({...settings, brandName: e.target.value})}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="defaultLanguage">Idioma Padrão</Label>
                  <Select 
                    value={settings.defaultLanguage}
                    onValueChange={(value) => setSettings({...settings, defaultLanguage: value})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pt-BR">Português (Brasil)</SelectItem>
                      <SelectItem value="en-US">Inglês (EUA)</SelectItem>
                      <SelectItem value="es-ES">Espanhol (Espanha)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="timezone">Fuso Horário</Label>
                  <Select 
                    value={settings.timezone}
                    onValueChange={(value) => setSettings({...settings, timezone: value})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="America/Sao_Paulo">America/São Paulo</SelectItem>
                      <SelectItem value="America/New_York">America/New York</SelectItem>
                      <SelectItem value="Europe/London">Europe/London</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <Separator />
              
              <div>
                <Label htmlFor="logo">Logo da Empresa</Label>
                <div className="flex items-center gap-4 mt-2">
                  {settings.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img 
                      src={settings.logoUrl} 
                      alt="Logo" 
                      className="h-16 w-16 object-contain rounded-[3px] border border-brand-border"
                    />
                  ) : (
                    <div className="h-16 w-16 bg-brand-surface-muted rounded-[3px] border border-brand-border flex items-center justify-center">
                      <span className="text-brand-muted text-xs font-mono">Sem logo</span>
                    </div>
                  )}
                  <Button variant="outline">Alterar Logo</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba de Branding */}
        <TabsContent value="branding" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personalização de Marca</CardTitle>
              <CardDescription>
                Personalize as cores e aparência do assistente
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <Label htmlFor="primaryColor">Cor Primária</Label>
                  <div className="flex items-center gap-2 mt-2">
                    <Input
                      id="primaryColor"
                      type="color"
                      value={settings.primaryColor}
                      onChange={(e) => setSettings({...settings, primaryColor: e.target.value})}
                      className="h-12 w-16 p-1"
                    />
                    <Input
                      value={settings.primaryColor}
                      onChange={(e) => setSettings({...settings, primaryColor: e.target.value})}
                      className="font-mono"
                    />
                  </div>
                </div>
                
                <div>
                  <Label htmlFor="secondaryColor">Cor Secundária</Label>
                  <div className="flex items-center gap-2 mt-2">
                    <Input
                      id="secondaryColor"
                      type="color"
                      value={settings.secondaryColor}
                      onChange={(e) => setSettings({...settings, secondaryColor: e.target.value})}
                      className="h-12 w-16 p-1"
                    />
                    <Input
                      value={settings.secondaryColor}
                      onChange={(e) => setSettings({...settings, secondaryColor: e.target.value})}
                      className="font-mono"
                    />
                  </div>
                </div>
              </div>
              
              <Separator />
              
              <div>
                <Label>Preview do Widget</Label>
                <div className="mt-4 p-6 bg-brand-surface-muted rounded-[3px] border border-brand-border">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="h-8 w-8 rounded-[3px] bg-brand-primary flex items-center justify-center shadow-sm">
                      <Bot className="h-4 w-4 text-white" />
                    </div>
                    <span className="font-semibold text-brand-foreground text-sm">Assistente Virtual</span>
                  </div>
                  <div 
                    className="inline-block px-4 py-2 rounded-[3px] shadow-sm text-sm"
                    style={{ backgroundColor: settings.primaryColor, color: 'white' }}
                  >
                    Olá! Como posso ajudá-lo hoje?
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba de Comportamento */}
        <TabsContent value="behavior" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Comportamento do Assistente</CardTitle>
              <CardDescription>
                Configure o tom de voz e mensagens padrão
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <Label htmlFor="voiceTone">Tom de Voz</Label>
                <Select 
                  value={settings.voiceTone}
                  onValueChange={(value: 'friendly' | 'professional' | 'enthusiastic' | 'formal') => setSettings({...settings, voiceTone: value})}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="friendly">Amigável</SelectItem>
                    <SelectItem value="professional">Profissional</SelectItem>
                    <SelectItem value="enthusiastic">Entusiástico</SelectItem>
                    <SelectItem value="formal">Formal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label htmlFor="welcomeMessage">Mensagem de Boas-Vindas</Label>
                <Textarea
                  id="welcomeMessage"
                  value={settings.welcomeMessage}
                  onChange={(e) => setSettings({...settings, welcomeMessage: e.target.value})}
                  rows={3}
                />
              </div>
              
              <div>
                <Label htmlFor="awayMessage">Mensagem de Ausência</Label>
                <Textarea
                  id="awayMessage"
                  value={settings.awayMessage}
                  onChange={(e) => setSettings({...settings, awayMessage: e.target.value})}
                  rows={3}
                />
                <p className="text-sm text-muted-foreground mt-1">
                  Mensagem exibida fora do horário comercial
                </p>
              </div>
              
              <Separator />
              
              <div>
                <Label>Horário Comercial</Label>
                <div className="space-y-3 mt-4">
                  {settings.businessHours.map((hour, index) => (
                    <div key={index} className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={hour.enabled}
                          onCheckedChange={(checked) => {
                            const newHours = [...settings.businessHours];
                            newHours[index].enabled = checked;
                            setSettings({...settings, businessHours: newHours});
                          }}
                        />
                        <span className="w-20">{hour.day}</span>
                      </div>
                      
                      {hour.enabled && (
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={hour.open}
                            onChange={(e) => {
                              const newHours = [...settings.businessHours];
                              newHours[index].open = e.target.value;
                              setSettings({...settings, businessHours: newHours});
                            }}
                            className="w-32"
                          />
                          <span>às</span>
                          <Input
                            type="time"
                            value={hour.close}
                            onChange={(e) => {
                              const newHours = [...settings.businessHours];
                              newHours[index].close = e.target.value;
                              setSettings({...settings, businessHours: newHours});
                            }}
                            className="w-32"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba de Integrações */}
        <TabsContent value="integrations" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Configurações de Integração</CardTitle>
              <CardDescription>
                Ative e configure as integrações com ferramentas externas
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[3px] bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
                        <Users className="h-5 w-5 text-sky-600" />
                      </div>
                      <div>
                        <h3 className="font-medium">CRM HubSpot</h3>
                        <p className="text-sm text-muted-foreground">Integração com HubSpot CRM</p>
                      </div>
                    </div>
                    <Switch
                      checked={settings.enabledIntegrations.crm}
                      onCheckedChange={() => handleIntegrationToggle('crm')}
                    />
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[3px] bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                        <Phone className="h-5 w-5 text-emerald-600" />
                      </div>
                      <div>
                        <h3 className="font-medium">WhatsApp Business</h3>
                        <p className="text-sm text-muted-foreground">Envio de mensagens via WhatsApp</p>
                      </div>
                    </div>
                    <Switch
                      checked={settings.enabledIntegrations.whatsapp}
                      onCheckedChange={() => handleIntegrationToggle('whatsapp')}
                    />
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[3px] bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                        <Mail className="h-5 w-5 text-rose-600" />
                      </div>
                      <div>
                        <h3 className="font-medium">Email Marketing</h3>
                        <p className="text-sm text-muted-foreground">Envio de emails transacionais</p>
                      </div>
                    </div>
                    <Switch
                      checked={settings.enabledIntegrations.email}
                      onCheckedChange={() => handleIntegrationToggle('email')}
                    />
                  </div>
                </div>
                
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[3px] bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                        <MessageSquare className="h-5 w-5 text-amber-600" />
                      </div>
                      <div>
                        <h3 className="font-medium">Sistema de Suporte</h3>
                        <p className="text-sm text-muted-foreground">Criação de tickets de suporte</p>
                      </div>
                    </div>
                    <Switch
                      checked={settings.enabledIntegrations.support}
                      onCheckedChange={() => handleIntegrationToggle('support')}
                    />
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-[3px] bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                        <MessageSquare className="h-5 w-5 text-purple-600" />
                      </div>
                      <div>
                        <h3 className="font-medium">Slack</h3>
                        <p className="text-sm text-muted-foreground">Notificações e colaboração</p>
                      </div>
                    </div>
                    <Switch
                      checked={settings.enabledIntegrations.slack}
                      onCheckedChange={() => handleIntegrationToggle('slack')}
                    />
                  </div>
                </div>
              </div>
              
              <Separator className="my-6" />
              
              <div className="space-y-4">
                <h3 className="font-medium">Configurações de Integração</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="hubspotApiKey">Chave API HubSpot</Label>
                    <Input id="hubspotApiKey" type="password" placeholder="Digite a chave API" />
                  </div>
                  <div>
                    <Label htmlFor="whatsappToken">Token WhatsApp</Label>
                    <Input id="whatsappToken" type="password" placeholder="Digite o token" />
                  </div>
                  <div>
                    <Label htmlFor="emailApiKey">Chave API Email</Label>
                    <Input id="emailApiKey" type="password" placeholder="Digite a chave API" />
                  </div>
                  <div>
                    <Label htmlFor="zendeskSubdomain">Domínio Zendesk</Label>
                    <Input id="zendeskSubdomain" placeholder="seu-domínio.zendesk.com" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba de Regras de Escalação */}
        <TabsContent value="rules" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Regras de Escalação</CardTitle>
              <CardDescription>
                Configure quando e como as conversas devem ser escaladas para humanos
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {settings.escalationRules.map((rule, index) => (
                  <Card key={rule.id}>
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-medium">{rule.name}</h4>
                          <p className="text-sm text-muted-foreground">
                            Quando {rule.condition} for {rule.value}, então {rule.action} para {rule.target}
                          </p>
                        </div>
                        <Button variant="outline" size="sm">Editar</Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                
                <Button variant="outline" className="w-full">
                  + Adicionar Nova Regra
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end mt-6">
        <Button onClick={handleSave} size="lg" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? 'Salvando...' : 'Salvar Configurações'}
        </Button>
      </div>
    </div>
    </ProtectedRoute>
  );
};

export default AdminClientsPage;