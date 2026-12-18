'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui/components/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@flowforge/ui/components/select';
import { Button } from '@flowforge/ui/components/button';
import { Badge } from '@flowforge/ui/components/badge';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';
import {
  TrendingUp,
  Users,
  DollarSign,
  Clock,
  Filter,
  Download
} from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { usePermissions } from '@/hooks/use-permissions';
import { useRouter } from 'next/navigation';
import { trpc } from '@/lib/trpc';

// Tipos para os dados de analytics (mapeados dos procs de CRM)
interface PipelineMetric {
  stage: string;
  count: number;
  totalValue: number;
  averageValue: number;
}

interface DealMetric {
  id: string;
  name: string;
  status: string;
  value: number;
  createdAt: Date;
}

interface ConversionMetric {
  totalLeads: number;
  convertedLeads: number;
  conversionRate: number;
  averageTimeToConversion: number;
}

interface DealAggregate {
  totalDeals: number;
  totalValue: number;
  averageValue: number;
  wonDeals: number;
  lostDeals: number;
  winRate: number;
}

interface OwnerMetric {
  ownerId: string;
  ownerName: string;
  dealsCount: number;
  dealsValue: number;
  leadsCount: number;
  conversionRate: number;
}

interface ForecastMetric {
  month: string;
  forecast: number;
}

const AdminAnalyticsPage = () => {
  const { isRoot } = usePermissions();
  const router = useRouter();
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'quarter' | 'year'>('month');
  const [metrics, setMetrics] = useState<any>({});
  const [conversationsData, setConversationsData] = useState<PipelineMetric[]>([]);
  const [leadsData, setLeadsData] = useState<DealMetric[]>([]);
  const [intentsData, setIntentsData] = useState<ForecastMetric[]>([]);

  const dealMetricsQuery = trpc.analytics.getDealMetrics.useQuery(undefined, { enabled: isRoot });
  const conversionQuery = trpc.analytics.getConversionMetrics.useQuery(undefined, { enabled: isRoot });
  const pipelineQuery = trpc.analytics.getPipelineStats.useQuery(undefined, { enabled: isRoot });
  const ownerQuery = trpc.analytics.getOwnerPerformance.useQuery(undefined, { enabled: isRoot });
  const forecastQuery = trpc.analytics.getForecast.useQuery({ months: timeRange === 'week' ? 1 : timeRange === 'month' ? 3 : timeRange === 'quarter' ? 6 : 12 }, { enabled: isRoot });
  const dealsQuery = trpc.deals.list.useQuery(undefined, { enabled: isRoot });

  useEffect(() => {
    const deal = (dealMetricsQuery.data ?? {}) as any;
    const conversion = (conversionQuery.data ?? {}) as ConversionMetric;
    const pipeline: PipelineMetric[] = (pipelineQuery.data ?? []).map((item) => ({
      stage: item.currencyCode ? `${item.stage} (${item.currencyCode})` : `${item.stage} (moeda pendente)`,
      count: item.count,
      totalValue: item.totalValue === null ? 0 : Number(item.totalValue),
      averageValue: item.averageValue === null ? 0 : Number(item.averageValue),
    }));

    const totalDeals = deal.totalDeals ?? 0;
    const conversionRate = conversion.conversionRate ?? 0;
    const qualifiedLeads = conversion.convertedLeads ?? 0;
    const totalLeads = conversion.totalLeads ?? 0;
    const avgTimeToConversion = conversion.averageTimeToConversion ?? 0;
    const winRate = deal.winRate ?? 0;

    setMetrics({
      totalDeals,
      avgTimeToConversion,
      winRate,
      conversionRate,
      qualifiedLeads,
      totalLeads,
    });

    setConversationsData(pipeline);
    setIntentsData((forecastQuery.data ?? []).map((item) => ({
      month: item.currencyCode ? `${item.month} (${item.currencyCode})` : `${item.month} (moeda pendente)`,
      forecast: item.weighted === null ? 0 : Number(item.weighted),
    })));
    setLeadsData((dealsQuery.data ?? []) as any[]);
  }, [dealMetricsQuery.data, conversionQuery.data, pipelineQuery.data, forecastQuery.data, dealsQuery.data]);

  const exportData = () => {
    const rows = [
      ['Métrica', 'Valor'],
      ['Total de Deals', String(metrics.totalDeals ?? 0)],
      ['Tempo Médio até Conversão (dias)', String(metrics.avgTimeToConversion ?? 0)],
      ['Taxa de Conversão (%)', String(metrics.conversionRate ?? 0)],
      ['Taxa de Vitória (%)', String(metrics.winRate ?? 0)],
      ['Leads Qualificados', String(metrics.qualifiedLeads ?? 0)],
      ['Total de Leads', String(metrics.totalLeads ?? 0)],
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto py-6 px-4">
      <div className="mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <TrendingUp className="h-8 w-8" />
              Analytics de Conversas
            </h1>
            <p className="text-muted-foreground mt-2">
              Métricas e insights sobre as conversas com seus clientes
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={timeRange} onValueChange={(value: any) => setTimeRange(value)}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">Última Semana</SelectItem>
                  <SelectItem value="month">Último Mês</SelectItem>
                  <SelectItem value="quarter">Último Trimestre</SelectItem>
                  <SelectItem value="year">Último Ano</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <Button onClick={exportData} variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Exportar
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total de Deals</CardDescription>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalDeals || 0}</div>
            <p className="text-xs text-muted-foreground">deals no pipeline</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Tempo Médio até Conversão</CardDescription>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.avgTimeToConversion || 0}d</div>
            <p className="text-xs text-muted-foreground">do lead ao primeiro deal</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Taxa de Conversão</CardDescription>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.conversionRate || 0}%</div>
            <p className="text-xs text-muted-foreground">leads convertidos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Taxa de Vitória</CardDescription>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.winRate || 0}%</div>
            <p className="text-xs text-muted-foreground">deals ganhos / total de deals</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Deals per Pipeline Stage */}
        <Card>
          <CardHeader>
            <CardTitle>Deals por Estágio do Pipeline</CardTitle>
            <CardDescription>Quantidade de deals em cada estágio</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={conversationsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="stage" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="count" fill="#3b82f6" name="Deals" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Revenue Forecast over Time */}
        <Card>
          <CardHeader>
            <CardTitle>Previsão de Receita</CardTitle>
            <CardDescription>Forecast de receita por mês</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={intentsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="forecast" stroke="#8884d8" name="Forecast" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Leads */}
      <Card>
        <CardHeader>
          <CardTitle>Leads Recentes</CardTitle>
          <CardDescription>Leads gerados nas últimas 24h</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4">Nome</th>
                  <th className="text-left py-3 px-4">Status</th>
                  <th className="text-left py-3 px-4">Valor</th>
                  <th className="text-left py-3 px-4">Criado</th>
                </tr>
              </thead>
              <tbody>
                {leadsData.map((lead) => (
                  <tr key={lead.id} className="border-b hover:bg-muted/50">
                    <td className="py-3 px-4 font-medium">{lead.name}</td>
                    <td className="py-3 px-4">
                      <Badge variant={lead.status === 'WON' ? 'default' : lead.status === 'LOST' ? 'destructive' : 'secondary'}>
                        {lead.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(lead.value)}
                    </td>
                    <td className="py-3 px-4">
                      {format(new Date(lead.createdAt), 'dd/MM/yyyy', { locale: ptBR })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="flex justify-between items-center mt-6">
            <p className="text-sm text-muted-foreground">
              Mostrando {leadsData.length} de {metrics.totalLeads || 0} leads
            </p>
            <Button variant="outline" onClick={() => router.push('/crm/leads')}>Ver Todos os Leads</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminAnalyticsPage;
