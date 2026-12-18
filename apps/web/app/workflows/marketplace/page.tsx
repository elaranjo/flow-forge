'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Filter, Download, Clock, Tag, Loader2 } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Badge, useToast } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { useI18n } from '@/providers/i18n-provider';
import { trpc } from '@/lib/trpc';

interface MarketplaceTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  difficulty: string;
  estimatedTime: string;
  tags: string[];
  code: string;
}

export default function MarketplacePage() {
  const router = useRouter();
  const { t } = useI18n();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('All');
  const [installingId, setInstallingId] = useState<string | null>(null);

  const { data, isLoading } = (trpc.workflows.listTemplates as any).useQuery(undefined);
  const templates: MarketplaceTemplate[] = data ?? [];

  const installMutation = (trpc.workflows.installTemplate as any).useMutation({
    onSuccess: (res: any) => {
      toast({
        title: t('marketplace.installSuccessTitle'),
        description: t('marketplace.installSuccessDescription'),
      });
      setInstallingId(null);
      router.push(`/workflows/${res.workflowId}`);
    },
    onError: (e: any) => {
      toast({ title: t('marketplace.installErrorTitle'), description: e.message, variant: 'error' });
      setInstallingId(null);
    },
  });

  const filteredTemplates = useMemo(() => {
    let result = templates;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tags?.some((tag) => tag.toLowerCase().includes(q)),
      );
    }

    if (selectedCategory !== 'All') {
      result = result.filter((t) => t.category === selectedCategory);
    }

    if (selectedDifficulty !== 'All') {
      result = result.filter((t) => t.difficulty === selectedDifficulty);
    }

    return result;
  }, [templates, searchQuery, selectedCategory, selectedDifficulty]);

  const categories = useMemo(() => new Set(templates.map((t) => t.category)), [templates]);

  const stats = {
    total: templates.length,
    categories: categories.size,
    avgTime: '8 min',
  };

  const handleInstall = (template: MarketplaceTemplate) => {
    setInstallingId(template.id);
    installMutation.mutate({
      templateId: template.id,
      name: template.name,
      code: template.code,
    });
  };

  const categoryOptions = [
    { value: 'All', label: t('marketplace.filters.categories.all') },
    { value: 'Sales', label: t('marketplace.filters.categories.sales') },
    { value: 'Marketing', label: t('marketplace.filters.categories.marketing') },
    { value: 'Support', label: t('marketplace.filters.categories.support') },
    { value: 'Operations', label: t('marketplace.filters.categories.operations') },
    { value: 'Finance', label: t('marketplace.filters.categories.finance') },
  ];

  const difficultyOptions = [
    { value: 'All', label: t('marketplace.filters.difficulties.all') },
    { value: 'Beginner', label: t('marketplace.filters.difficulties.beginner') },
    { value: 'Intermediate', label: t('marketplace.filters.difficulties.intermediate') },
    { value: 'Advanced', label: t('marketplace.filters.difficulties.advanced') },
  ];

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-brand-foreground">{t('marketplace.title')}</h1>
          <p className="text-brand-muted mt-2">
            {t('marketplace.stats.heroSubtitle', {
              total: stats.total,
              categories: stats.categories,
            })}
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="border-brand-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-brand-muted">
                    {t('marketplace.stats.cards.totalTemplates')}
                  </p>
                  <p className="text-2xl font-bold text-brand-foreground">{stats.total}</p>
                </div>
                <Filter className="h-8 w-8 text-brand-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-brand-muted">
                    {t('marketplace.stats.cards.categories')}
                  </p>
                  <p className="text-2xl font-bold text-brand-foreground">{stats.categories}</p>
                </div>
                <Download className="h-8 w-8 text-brand-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-brand-muted">
                    {t('marketplace.stats.cards.avgSetupTime')}
                  </p>
                  <p className="text-2xl font-bold text-brand-foreground">{stats.avgTime}</p>
                </div>
                <Clock className="h-8 w-8 text-brand-primary" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search and Filters */}
        <Card className="border-brand-border">
          <CardContent className="pt-6">
            <div className="space-y-4">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-brand-muted" />
                <Input
                  placeholder={t('marketplace.filters.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px]">
                  <label className="text-sm font-medium text-brand-foreground mb-2 block">
                    {t('marketplace.filters.categoryLabel')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {categoryOptions.map((option) => (
                      <Button
                        key={option.value}
                        variant={selectedCategory === option.value ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedCategory(option.value)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 min-w-[200px]">
                  <label className="text-sm font-medium text-brand-foreground mb-2 block">
                    {t('marketplace.filters.difficultyLabel')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {difficultyOptions.map((option) => (
                      <Button
                        key={option.value}
                        variant={selectedDifficulty === option.value ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedDifficulty(option.value)}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results Count */}
        <div className="flex items-center justify-between">
          <p className="text-sm text-brand-muted">
            {t(
              filteredTemplates.length === 1
                ? 'marketplace.results.showingSingle'
                : 'marketplace.results.showingMultiple',
              { count: filteredTemplates.length },
            )}
          </p>
          {(searchQuery || selectedCategory !== 'All' || selectedDifficulty !== 'All') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSelectedDifficulty('All');
              }}
            >
              {t('marketplace.filters.clearFilters')}
            </Button>
          )}
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              installing={installingId === template.id}
              onInstall={() => handleInstall(template)}
              onClick={() => router.push(`/workflows/marketplace/${template.id}`)}
            />
          ))}
        </div>

        {filteredTemplates.length === 0 && (
          <Card className="border-brand-border">
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">
                {t('marketplace.results.noResults.message')}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setSelectedDifficulty('All');
                }}
              >
                {t('marketplace.filters.clearFilters')}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}

interface TemplateCardProps {
  template: MarketplaceTemplate;
  installing: boolean;
  onInstall: () => void;
  onClick: () => void;
}

function TemplateCard({ template, installing, onInstall, onClick }: TemplateCardProps) {
  const { t } = useI18n();
  const difficultyColors: Record<string, string> = {
    Beginner: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    Intermediate: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
    Advanced: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  };

  return (
    <Card className="border-brand-border hover:border-brand-primary transition-all hover:shadow-lg">
      <CardHeader className="cursor-pointer" onClick={onClick}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="text-3xl">{template.icon}</div>
            <div>
              <CardTitle className="text-lg">{template.name}</CardTitle>
              <p className="text-sm text-brand-muted mt-1">{template.category}</p>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-brand-muted line-clamp-2">{template.description}</p>

        <div className="flex items-center gap-2 flex-wrap">
          <Badge className={difficultyColors[template.difficulty]}>{template.difficulty}</Badge>
          <Badge variant="outline" className="gap-1">
            <Clock className="h-3 w-3" />
            {template.estimatedTime}
          </Badge>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {template.tags?.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="secondary" className="text-xs gap-1">
              {tag}
            </Badge>
          ))}
          {template.tags && template.tags.length > 3 && (
            <Badge variant="secondary" className="text-xs">
              +{template.tags.length - 3}
            </Badge>
          )}
        </div>

        <div className="pt-2" onClick={(e) => e.stopPropagation()}>
          <Button className="w-full" size="sm" onClick={onInstall} disabled={installing}>
            {installing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t('marketplace.installingButton')}
              </>
            ) : (
              <>
                <Download className="h-4 w-4 mr-2" />
                {t('marketplace.installButton')}
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
