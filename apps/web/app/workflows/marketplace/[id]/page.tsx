'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Download, Clock, Tag, CheckCircle, Copy } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Badge, useToast } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { useI18n } from '@/providers/i18n-provider';
import { trpc } from '@/lib/trpc';

export default function TemplateDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useI18n();
  const { toast } = useToast();
  const [isInstalling, setIsInstalling] = useState(false);

  const templateId = params.id as string;

  const { data: templates = [] } = (trpc.workflows.listTemplates as any).useQuery(undefined);
  const template = templates.find((tpl: any) => tpl.id === templateId);

  const installMutation = trpc.workflows.installTemplate.useMutation({
    onSuccess: (data) => {
      toast({
        title: t('legacy.workflows.templateDetail.toasts.installSuccessTitle'),
        description: t('legacy.workflows.templateDetail.toasts.installSuccessDescription', {
          name: template?.name ?? '',
        }),
      });
      router.push(`/workflows/${data.workflowId}`);
    },
    onError: (error) => {
      toast({
        title: t('legacy.workflows.templateDetail.toasts.installErrorTitle'),
        description: error.message,
        variant: 'error',
      });
      setIsInstalling(false);
    },
  });

  const handleInstall = () => {
    if (!template) return;

    setIsInstalling(true);
    installMutation.mutate({
      templateId: template.id,
      name: template.name,
      code: template.code,
    });
  };

  const handleCopyCode = () => {
    if (!template) return;

    navigator.clipboard.writeText(template.code);
    toast({
      title: t('legacy.workflows.templateDetail.toasts.copyCodeTitle'),
      description: t('legacy.workflows.templateDetail.toasts.copyCodeDescription'),
    });
  };

  if (!template) {
    return (
      <ProtectedRoute>
        <div className="p-6">
          <Card className="border-brand-border">
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t('legacy.workflows.templateDetail.notFound')}</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => router.push('/workflows/marketplace')}
              >
                {t('legacy.workflows.templateDetail.backToMarketplace')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  const difficultyColors = {
    Beginner: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    Intermediate: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
    Advanced: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  };

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/workflows/marketplace')}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('legacy.workflows.templateDetail.backToMarketplace')}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Template Info */}
            <Card className="border-brand-border">
              <CardHeader>
                <div className="flex items-start gap-4">
                  <div className="text-5xl">{template.icon}</div>
                  <div className="flex-1">
                    <CardTitle className="text-2xl">{template.name}</CardTitle>
                    <p className="text-brand-muted mt-2">{template.description}</p>
                    <div className="flex items-center gap-2 mt-4 flex-wrap">
                      <Badge className={difficultyColors[template.difficulty]}>
                        {template.difficulty}
                      </Badge>
                      <Badge variant="outline" className="gap-1">
                        <Clock className="h-3 w-3" />
                        {template.estimatedTime}
                      </Badge>
                      <Badge variant="outline">{template.category}</Badge>
                    </div>
                  </div>
                </div>
              </CardHeader>
            </Card>

            {/* Use Cases */}
            <Card className="border-brand-border">
              <CardHeader>
                <CardTitle>{t('legacy.workflows.templateDetail.useCases')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {template.useCases.map((useCase, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <CheckCircle className="h-5 w-5 text-brand-success mt-0.5 flex-shrink-0" />
                      <span className="text-brand-foreground">{useCase}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* Requirements */}
            {template.requirements && template.requirements.length > 0 && (
              <Card className="border-brand-border">
                <CardHeader>
                  <CardTitle>{t('legacy.workflows.templateDetail.requirements')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {template.requirements.map((req, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="text-brand-muted">•</span>
                        <span className="text-brand-foreground">{req}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* Code Preview */}
            <Card className="border-brand-border">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{t('legacy.workflows.templateDetail.codePreview')}</CardTitle>
                  <Button variant="outline" size="sm" onClick={handleCopyCode} className="gap-2">
                    <Copy className="h-4 w-4" />
                    {t('legacy.workflows.templateDetail.copyCode')}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <pre className="text-xs bg-brand-surface-muted p-4 rounded border border-brand-border overflow-x-auto">
                  <code>{template.code}</code>
                </pre>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Install Card */}
            <Card className="border-brand-border sticky top-6">
              <CardHeader>
                <CardTitle>{t('legacy.workflows.templateDetail.installTemplate')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button
                  className="w-full"
                  size="lg"
                  onClick={handleInstall}
                  disabled={isInstalling}
                >
                  <Download className="h-5 w-5 mr-2" />
                  {isInstalling
                    ? t('legacy.workflows.templateDetail.installing')
                    : t('legacy.workflows.templateDetail.installTemplate')}
                </Button>

                <div className="text-sm text-brand-muted space-y-2">
                  <p>{t('legacy.workflows.templateDetail.benefits.oneClick')}</p>
                  <p>{t('legacy.workflows.templateDetail.benefits.customizable')}</p>
                  <p>{t('legacy.workflows.templateDetail.benefits.productionReady')}</p>
                </div>
              </CardContent>
            </Card>

            {/* Tags */}
            <Card className="border-brand-border">
              <CardHeader>
                <CardTitle>{t('legacy.workflows.templateDetail.tags')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {template.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1">
                      <Tag className="h-3 w-3" />
                      {tag}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card className="border-brand-border">
              <CardHeader>
                <CardTitle>{t('legacy.workflows.templateDetail.quickStats')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-brand-muted">
                    {t('legacy.workflows.templateDetail.category')}
                  </span>
                  <span className="text-sm font-medium text-brand-foreground">
                    {template.category}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-brand-muted">
                    {t('legacy.workflows.templateDetail.difficulty')}
                  </span>
                  <span className="text-sm font-medium text-brand-foreground">
                    {template.difficulty}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-brand-muted">
                    {t('legacy.workflows.templateDetail.setupTime')}
                  </span>
                  <span className="text-sm font-medium text-brand-foreground">
                    {template.estimatedTime}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
