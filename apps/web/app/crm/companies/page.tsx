'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Building2, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, Input, Skeleton } from '@flowforge/ui';
import { ProtectedRoute } from '../../../components/auth/protected-route';
import { PermissionGate } from '../../../components/auth/permission-gate';
import { trpc } from '../../../lib/trpc';
import { CreateCompanyDialog } from '../../../components/crm/create-company-dialog';
import { useI18n } from '@/providers/i18n-provider';

export default function CompaniesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const { data: companies, isLoading, error } = trpc.companies.list.useQuery();
  const { t } = useI18n();

  const filteredCompanies = companies?.filter((company) =>
    company.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if ((error as any)?.data?.code === "FORBIDDEN") {
    return (
      <ProtectedRoute>
        <div className="p-6 space-y-6">
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <Building2 className="w-12 h-12 mx-auto text-brand-muted" />
              <h1 className="text-2xl font-semibold tracking-tight">
                {t("crm.planGate.crmUnavailableTitle")}
              </h1>
              <p className="text-brand-muted max-w-md mx-auto">
                {t("crm.planGate.crmUnavailableDescription")}
              </p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">{t("crm.companies.title")}</h1>
            <p className="text-sm text-brand-muted mt-1">{t("crm.companies.description")}</p>
          </div>
          <PermissionGate permission="companies.create">
            <CreateCompanyDialog />
          </PermissionGate>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-brand-muted w-4 h-4" />
          <Input
            type="text"
            placeholder={t("crm.companies.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 rounded-[3px] border-brand-border bg-brand-surface"
          />
        </div>

        {/* Companies Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="border-brand-border p-6 space-y-3 rounded-[3px]">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-12 h-12 rounded-[3px]" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </Card>
            ))}
          </div>
        ) : filteredCompanies && filteredCompanies.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCompanies.map((company) => (
              <Link key={company.id} href={`/crm/companies/${company.id}`}>
                <Card className="hover:shadow-md transition-shadow cursor-pointer border-brand-border rounded-[3px]">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-[3px] bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center">
                          <Building2 className="w-6 h-6 text-brand-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-base font-semibold text-brand-foreground">{company.name}</CardTitle>
                          {company.industry && (
                            <p className="text-xs text-brand-muted">{company.industry}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      {company.website && (
                        <div className="flex items-center gap-2 text-brand-muted">
                          <span className="font-medium">{t("crm.companies.card.website")}:</span>
                          <span className="truncate">{company.website}</span>
                        </div>
                      )}
                      {company.size && (
                        <div className="flex items-center gap-2 text-brand-muted">
                          <span className="font-medium">{t("crm.companies.card.size")}:</span>
                          <span>{company.size}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-brand-muted">
                        <span className="font-medium">{t("crm.companies.card.contacts")}:</span>
                        <span>{company.contacts?.length || 0}</span>
                      </div>
                      <div className="flex items-center gap-2 text-brand-muted">
                        <span className="font-medium">{t("crm.companies.card.deals")}:</span>
                        <span>{company.deals?.length || 0}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Building2 className="w-12 h-12 mx-auto text-brand-muted mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("crm.companies.empty.title")}</h3>
              <p className="text-brand-muted mb-4">
                {searchTerm
                  ? t("crm.companies.empty.filteredDescription")
                  : t("crm.companies.empty.initialDescription")}
              </p>
              {!searchTerm && (
                <PermissionGate permission="companies.create">
                  <CreateCompanyDialog />
                </PermissionGate>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}
