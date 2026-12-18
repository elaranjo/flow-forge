"use client";

import { useState } from "react";
import {
  Calendar,
  Search,
  Filter,
  Clock,
  User,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  CheckCircle,
  XCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { format } from "date-fns";
import { ptBR, enUS } from "date-fns/locale";
import { useI18n } from "@/providers/i18n-provider";
import { BookingDetailsModal } from "@/components/bookings/booking-details-modal";

type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELED" | "COMPLETED" | "ALL";

interface Booking {
  id: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  start: Date;
  end: Date;
  status: string;
  service?: {
    id: string;
    name: string;
    durationMin: number;
    price?: number | null;
  } | null;
  resource?: {
    id: string;
    name: string;
  } | null;
}

const statusConfig: Record<string, { label: string; color: string; icon: any }> = {
  PENDING: {
    label: "Pendente",
    color: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
    icon: AlertCircle,
  },
  CONFIRMED: {
    label: "Confirmado",
    color: "bg-green-500/10 text-green-600 border-green-500/20",
    icon: CheckCircle,
  },
  CANCELED: {
    label: "Cancelado",
    color: "bg-red-500/10 text-red-600 border-red-500/20",
    icon: XCircle,
  },
  COMPLETED: {
    label: "Concluído",
    color: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    icon: CheckCircle,
  },
};

export default function BookingsPage() {
  const { t, locale } = useI18n();
  const [statusFilter, setStatusFilter] = useState<BookingStatus>("CONFIRMED");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const dateLocale = locale === 'pt' ? ptBR : enUS;

  // Query bookings
  const { data, isLoading } = trpc.calendar.getBookings.useQuery({
    status: statusFilter,
    search: searchQuery || undefined,
    limit: itemsPerPage,
    offset: (currentPage - 1) * itemsPerPage,
  });

  // Remove duplicatas pelo ID (caso existam)
  const rawBookings = (data?.bookings || []) as Booking[];
  const bookings: Booking[] = Array.from(
    new Map(rawBookings.map((b) => [b.id, b])).values()
  );
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / itemsPerPage);

  const statusConfig: Record<string, { label: string; color: string; icon: any }> = {
    PENDING: {
      label: t("calendar.bookings.status.pending"),
      color: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
      icon: AlertCircle,
    },
    CONFIRMED: {
      label: t("calendar.bookings.status.confirmed"),
      color: "bg-green-500/10 text-green-600 border-green-500/20",
      icon: CheckCircle,
    },
    CANCELED: {
      label: t("calendar.bookings.status.canceled"),
      color: "bg-red-500/10 text-red-600 border-red-500/20",
      icon: XCircle,
    },
    COMPLETED: {
      label: t("calendar.bookings.status.completed"),
      color: "bg-blue-500/10 text-blue-600 border-blue-500/20",
      icon: CheckCircle,
    },
  };

  // Reset to page 1 when filters change
  const handleFilterChange = (newFilter: BookingStatus) => {
    setStatusFilter(newFilter);
    setCurrentPage(1);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
  };

  const formatCurrency = (value?: number | null) => {
    if (!value) return locale === 'pt' ? "R$ 0,00" : "$ 0.00";
    return new Intl.NumberFormat(locale === 'pt' ? "pt-BR" : "en-US", {
      style: "currency",
      currency: locale === 'pt' ? "BRL" : "USD", // Assuming BRL is default but adjusting format
    }).format(value);
  };

  const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes}min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
  };

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Calendar className="h-8 w-8 text-brand-foreground" />
          <h1 className="text-3xl font-bold text-brand-foreground">
            {t("calendar.bookings.title")}
          </h1>
        </div>
        <p className="text-brand-muted">
          {t("calendar.bookings.subtitle")}
        </p>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
          <input
            type="text"
            placeholder={t("calendar.bookings.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full rounded-lg border border-brand-border bg-brand-surface pl-10 pr-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="h-4 w-4 text-brand-muted" />
          <button
            onClick={() => handleFilterChange("CONFIRMED")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${statusFilter === "CONFIRMED"
              ? "bg-green-600 text-white"
              : "border border-green-500/20 bg-green-500/5 text-green-600 hover:bg-green-500/10"
              }`}
          >
            {t("calendar.bookings.status.confirmed")}
          </button>
          <button
            onClick={() => handleFilterChange("COMPLETED")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${statusFilter === "COMPLETED"
              ? "bg-blue-600 text-white"
              : "border border-blue-500/20 bg-blue-500/5 text-blue-600 hover:bg-blue-500/10"
              }`}
          >
            {t("calendar.bookings.status.completed")}
          </button>
          <button
            onClick={() => handleFilterChange("CANCELED")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${statusFilter === "CANCELED"
              ? "bg-red-600 text-white"
              : "border border-red-500/20 bg-red-500/5 text-red-600 hover:bg-red-500/10"
              }`}
          >
            {t("calendar.bookings.status.canceled")}
          </button>
          <button
            onClick={() => handleFilterChange("ALL")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${statusFilter === "ALL"
              ? "bg-brand-foreground text-white"
              : "border border-brand-border bg-brand-surface text-brand-foreground hover:bg-brand-surface-muted"
              }`}
          >
            {t("calendar.bookings.status.all")}
          </button>
        </div>
      </div>

      {/* Bookings List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-brand-muted">{t("calendar.bookings.loading")}</div>
          </div>
        ) : bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-brand-border bg-brand-surface py-12">
            <Calendar className="mb-4 h-12 w-12 text-brand-muted" />
            <p className="text-brand-muted">
              {searchQuery || statusFilter !== "ALL"
                ? t("calendar.bookings.emptyFiltered")
                : t("calendar.bookings.empty")}
            </p>
          </div>
        ) : (
          bookings.map((booking) => {
            const StatusIcon = statusConfig[booking.status]?.icon || AlertCircle;

            return (
              <div
                id={booking.id}
                key={booking.id}
                className="cursor-pointer rounded-lg border border-brand-border bg-brand-surface p-4 transition-all hover:shadow-md"
                onClick={() => setSelectedBooking(booking)}
              >
                <div className="flex items-start gap-4">
                  {/* Date Badge */}
                  <div className="flex-shrink-0 text-center">
                    <div className="rounded-lg border border-brand-border bg-brand-surface-muted p-3">
                      <div className="text-xs text-brand-muted uppercase">
                        {format(new Date(booking.start), "MMM", { locale: dateLocale })}
                      </div>
                      <div className="text-2xl font-bold text-brand-foreground">
                        {format(new Date(booking.start), "dd")}
                      </div>
                      <div className="text-xs text-brand-muted">
                        {format(new Date(booking.start), "EEE", { locale: dateLocale })}
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div>
                        <h3 className="font-semibold text-brand-foreground mb-1">
                          {booking.service?.name || t("calendar.bookings.card.untitled", { name: booking.customerName || t("calendar.bookings.card.noName") })}
                        </h3>
                        <div className="flex items-center gap-2 text-sm text-brand-muted">
                          <Clock className="h-3 w-3" />
                          <span>
                            {format(new Date(booking.start), "HH:mm")} -{" "}
                            {format(new Date(booking.end), "HH:mm")}
                          </span>
                          {booking.service?.durationMin && (
                            <>
                              <span>•</span>
                              <span>{formatDuration(booking.service.durationMin)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div
                        className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${statusConfig[booking.status]?.color || ""
                          }`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {statusConfig[booking.status]?.label || booking.status}
                      </div>
                    </div>

                    {/* Customer Info */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
                      <div className="flex items-center gap-2 text-sm text-brand-muted">
                        <User className="h-3 w-3" />
                        <span>{booking.customerName}</span>
                      </div>
                      {booking.customerPhone && (
                        <div className="flex items-center gap-2 text-sm text-brand-muted">
                          <Phone className="h-3 w-3" />
                          <span>{booking.customerPhone}</span>
                        </div>
                      )}
                      {booking.customerEmail && (
                        <div className="flex items-center gap-2 text-sm text-brand-muted">
                          <Mail className="h-3 w-3" />
                          <span className="truncate">{booking.customerEmail}</span>
                        </div>
                      )}
                      {booking.resource && (
                        <div className="flex items-center gap-2 text-sm text-brand-muted">
                          <MapPin className="h-3 w-3" />
                          <span>{booking.resource.name}</span>
                        </div>
                      )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center pt-3 border-t border-brand-border">
                      <div className="flex items-center gap-1 text-sm font-medium text-brand-foreground">
                        <DollarSign className="h-4 w-4" />
                        {formatCurrency(booking.service?.price)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <div className="text-sm text-brand-muted">
            {t("calendar.bookings.pagination.info", {
              current: currentPage,
              total: totalPages,
              count: total
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm font-medium text-brand-foreground hover:bg-brand-surface-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              {t("calendar.bookings.pagination.previous")}
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`h-9 w-9 rounded-lg text-sm font-medium transition-colors ${currentPage === pageNum
                      ? "bg-brand-foreground text-white"
                      : "border border-brand-border bg-brand-surface text-brand-foreground hover:bg-brand-surface-muted"
                      }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm font-medium text-brand-foreground hover:bg-brand-surface-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {t("calendar.bookings.pagination.next")}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Booking Details Modal */}
      <BookingDetailsModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onUpdate={() => {
          // Refetch bookings after update
          window.location.reload();
        }}
      />
    </div>
  );
}
