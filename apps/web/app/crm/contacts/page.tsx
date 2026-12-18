'use client';

import { useState } from 'react';
import Link from 'next/link';
import { User, Plus, Search, Building2, Mail, Phone } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Skeleton, Badge } from '@flowforge/ui';
import { ProtectedRoute } from '../../../components/auth/protected-route';
import { trpc } from '../../../lib/trpc';
import { CreateContactDialog } from '../../../components/crm/create-contact-dialog';
import { useI18n } from '@/providers/i18n-provider';

export default function ContactsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const { data: contacts, isLoading } = trpc.contacts.list.useQuery();
  const { t } = useI18n();

  const filteredContacts = contacts?.filter((contact) =>
    contact.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    contact.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">{t("crm.contacts.title")}</h1>
            <p className="text-sm text-brand-muted mt-1">{t("crm.contacts.description")}</p>
          </div>
          <CreateContactDialog />
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-brand-muted w-4 h-4" />
          <Input
            type="text"
            placeholder={t("crm.contacts.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 rounded-[3px] border-brand-border bg-brand-surface"
          />
        </div>

        {/* Contacts List */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="border-brand-border p-6 space-y-3 rounded-[3px]">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-12 h-12 rounded-[3px]" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </Card>
            ))}
          </div>
        ) : filteredContacts && filteredContacts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredContacts.map((contact) => (
              <Link key={contact.id} href={`/crm/contacts/${contact.id}`}>
                <Card className="hover:shadow-md transition-shadow cursor-pointer border-brand-border rounded-[3px]">
                  <CardHeader>
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-[3px] bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center">
                        <User className="w-6 h-6 text-brand-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base font-semibold truncate text-brand-foreground">{contact.name}</CardTitle>
                        {contact.position && (
                          <p className="text-xs text-brand-muted truncate">{contact.position}</p>
                        )}
                        <div className="flex items-center gap-1 mt-1.5">
                          <Badge variant={contact.type === 'B2B' ? 'cyan' : 'success'} className="text-[10px]">
                            {t(`crm.contacts.types.${contact.type}`)}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      {contact.email && (
                        <div className="flex items-center gap-2 text-brand-muted">
                          <Mail className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">{contact.email}</span>
                        </div>
                      )}
                      {contact.phone && (
                        <div className="flex items-center gap-2 text-brand-muted">
                          <Phone className="w-4 h-4 flex-shrink-0" />
                          <span>{contact.phone}</span>
                        </div>
                      )}
                      {contact.company && (
                        <div className="flex items-center gap-2 text-brand-muted">
                          <Building2 className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">{contact.company.name}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-4 text-brand-muted pt-2 border-t">
                        <div>
                          <span className="font-medium">{t("crm.leads.title")}:</span> {contact.leads?.length || 0}
                        </div>
                        <div>
                          <span className="font-medium">{t("navigation.deals")}:</span> {contact.deals?.length || 0}
                        </div>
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
              <User className="w-12 h-12 mx-auto text-brand-muted mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("crm.contacts.empty.title")}</h3>
              <p className="text-brand-muted mb-4">
                {searchTerm
                  ? t("crm.contacts.empty.filteredDescription")
                  : t("crm.contacts.empty.initialDescription")}
              </p>
              {!searchTerm && (
                <CreateContactDialog />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}
