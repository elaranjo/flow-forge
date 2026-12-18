"use client";

import { useState } from "react";
import { format } from "date-fns";
import { enUS, es, ptBR } from "date-fns/locale";
import {
  X,
  Calendar,
  Clock,
  User,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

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

interface BookingDetailsModalProps {
  booking: Booking | null;
  onClose: () => void;
  onUpdate?: () => void;
}

export function BookingDetailsModal({ booking, onClose, onUpdate }: BookingDetailsModalProps) {
  const { t, locale } = useI18n();
  const dateLocale = locale === "pt" ? ptBR : locale === "es" ? es : enUS;
  const [isEditing, setIsEditing] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const statusConfig: Record<string, { label: string; color: string; icon: any }> = {
    PENDING: {
      label: t("legacy.bookings.details.status.pending"),
      color: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
      icon: AlertCircle,
    },
    CONFIRMED: {
      label: t("legacy.bookings.details.status.confirmed"),
      color: "bg-green-500/10 text-green-600 border-green-500/20",
      icon: CheckCircle,
    },
    CANCELED: {
      label: t("legacy.bookings.details.status.canceled"),
      color: "bg-red-500/10 text-red-600 border-red-500/20",
      icon: XCircle,
    },
    COMPLETED: {
      label: t("legacy.bookings.details.status.completed"),
      color: "bg-blue-500/10 text-blue-600 border-blue-500/20",
      icon: CheckCircle,
    },
  };

  const utils = trpc.useUtils();

  // Mutations
  const updateBooking = trpc.calendar.updateBooking.useMutation({
    onSuccess: () => {
      utils.calendar.getBookings.invalidate();
      onUpdate?.();
      setIsEditing(false);
    },
  });

  const cancelBooking = trpc.calendar.cancelBooking.useMutation({
    onSuccess: () => {
      utils.calendar.getBookings.invalidate();
      onUpdate?.();
      onClose();
    },
  });

  const deleteBooking = trpc.calendar.deleteBooking.useMutation({
    onSuccess: () => {
      utils.calendar.getBookings.invalidate();
      onUpdate?.();
      onClose();
    },
  });

  if (!booking) return null;

  const StatusIcon = statusConfig[booking.status]?.icon || AlertCircle;

  const formatCurrency = (value?: number | null) => {
    const localeName = locale === "pt" ? "pt-BR" : locale === "es" ? "es-ES" : "en-US";
    return new Intl.NumberFormat(localeName, {
      style: "currency",
      currency: "BRL",
    }).format(value ?? 0);
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0 && mins > 0) return `${hours}h ${mins}min`;
    if (hours > 0) return `${hours}h`;
    return `${mins}min`;
  };

  const handleCancel = () => {
    cancelBooking.mutate({ bookingId: booking.id });
  };

  const handleDelete = () => {
    if (confirm(t("legacy.bookings.details.confirmDelete"))) {
      deleteBooking.mutate({ bookingId: booking.id });
    }
  };

  const handleConfirm = () => {
    updateBooking.mutate({
      bookingId: booking.id,
      status: "CONFIRMED",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[3px] bg-brand-surface shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-brand-border bg-brand-surface px-6 py-4">
          <h2 className="text-xl font-semibold text-brand-foreground">
            {t("legacy.bookings.details.title")}
          </h2>
          <button
            onClick={onClose}
            className="rounded-[3px] p-2 text-brand-muted hover:bg-brand-surface-muted hover:text-brand-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Status Badge */}
          <div className="flex items-center justify-between">
            <div
              className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 text-sm font-medium ${
                statusConfig[booking.status]?.color || ""
              }`}
            >
              <StatusIcon className="h-4 w-4" />
              {statusConfig[booking.status]?.label || booking.status}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {booking.status === "PENDING" && (
                <button
                  onClick={handleConfirm}
                  disabled={updateBooking.isPending}
                  className="inline-flex items-center gap-2 rounded-[3px] bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  <CheckCircle className="h-4 w-4" />
                  {t("legacy.bookings.details.actions.confirm")}
                </button>
              )}
              {booking.status !== "CANCELED" && (
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  disabled={cancelBooking.isPending}
                  className="inline-flex items-center gap-2 rounded-[3px] bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  <XCircle className="h-4 w-4" />
                  {t("legacy.bookings.details.actions.cancel")}
                </button>
              )}
            </div>
          </div>

          {/* Service Info */}
          {booking.service && (
            <div className="rounded-[3px] border border-brand-border bg-brand-surface-muted p-4">
              <h3 className="text-lg font-semibold text-brand-foreground mb-2">
                {booking.service.name}
              </h3>
              <div className="flex items-center gap-4 text-sm text-brand-muted">
                <div className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {formatDuration(booking.service.durationMin)}
                </div>
                <div className="flex items-center gap-1">
                  <DollarSign className="h-4 w-4" />
                  {formatCurrency(booking.service.price)}
                </div>
              </div>
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-[3px] border border-brand-border p-4">
              <div className="flex items-center gap-2 text-sm text-brand-muted mb-2">
                <Calendar className="h-4 w-4" />
                <span className="font-medium">{t("legacy.bookings.details.labels.date")}</span>
              </div>
              <p className="text-brand-foreground font-semibold">
                {format(new Date(booking.start), "PPP", { locale: dateLocale })}
              </p>
              <p className="text-sm text-brand-muted">
                {format(new Date(booking.start), "EEEE", { locale: dateLocale })}
              </p>
            </div>

            <div className="rounded-[3px] border border-brand-border p-4">
              <div className="flex items-center gap-2 text-sm text-brand-muted mb-2">
                <Clock className="h-4 w-4" />
                <span className="font-medium">{t("legacy.bookings.details.labels.time")}</span>
              </div>
              <p className="text-brand-foreground font-semibold">
                {format(new Date(booking.start), "HH:mm")} - {format(new Date(booking.end), "HH:mm")}
              </p>
              <p className="text-sm text-brand-muted">
                {booking.service?.durationMin
                  ? formatDuration(booking.service.durationMin)
                  : t("legacy.bookings.details.labels.durationNotSpecified")}
              </p>
            </div>
          </div>

          {/* Customer Info */}
          <div className="rounded-[3px] border border-brand-border p-4 space-y-3">
            <h4 className="font-semibold text-brand-foreground mb-3">{t("legacy.bookings.details.labels.customerInfo")}</h4>
            
            <div className="flex items-center gap-3">
              <User className="h-5 w-5 text-brand-muted" />
              <div>
                <p className="text-sm text-brand-muted">{t("legacy.bookings.details.labels.name")}</p>
                <p className="text-brand-foreground font-medium">{booking.customerName}</p>
              </div>
            </div>

            {booking.customerPhone && (
              <div className="flex items-center gap-3">
                <Phone className="h-5 w-5 text-brand-muted" />
                <div>
                  <p className="text-sm text-brand-muted">{t("legacy.bookings.details.labels.phone")}</p>
                  <p className="text-brand-foreground font-medium">{booking.customerPhone}</p>
                </div>
              </div>
            )}

            {booking.customerEmail && (
              <div className="flex items-center gap-3">
                <Mail className="h-5 w-5 text-brand-muted" />
                <div>
                  <p className="text-sm text-brand-muted">{t("legacy.bookings.details.labels.email")}</p>
                  <p className="text-brand-foreground font-medium">{booking.customerEmail}</p>
                </div>
              </div>
            )}

            {booking.resource && (
              <div className="flex items-center gap-3">
                <MapPin className="h-5 w-5 text-brand-muted" />
                <div>
                  <p className="text-sm text-brand-muted">{t("legacy.bookings.details.labels.resource")}</p>
                  <p className="text-brand-foreground font-medium">{booking.resource.name}</p>
                </div>
              </div>
            )}
          </div>

          {/* Danger Zone */}
          <div className="rounded-[3px] border border-red-500/20 bg-red-500/5 p-4">
            <h4 className="font-semibold text-red-600 mb-2">{t("legacy.bookings.details.labels.dangerZone")}</h4>
            <p className="text-sm text-brand-muted mb-3">
              {t("legacy.bookings.details.labels.dangerDescription")}
            </p>
            <button
              onClick={handleDelete}
              disabled={deleteBooking.isPending}
              className="inline-flex items-center gap-2 rounded-[3px] border border-red-600 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600 hover:text-white disabled:opacity-50 transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              {t("legacy.bookings.details.actions.delete")}
            </button>
          </div>
        </div>

        {/* Cancel Confirmation Modal */}
        {showCancelConfirm && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-[3px]">
            <div className="bg-brand-surface rounded-[3px] p-6 max-w-md mx-4 shadow-xl">
              <h3 className="text-lg font-semibold text-brand-foreground mb-2">
                {t("legacy.bookings.details.cancelDialog.title")}
              </h3>
              <p className="text-sm text-brand-muted mb-4">
                {t("legacy.bookings.details.cancelDialog.description")}
              </p>
              <div className="flex items-center gap-3 justify-end">
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="rounded-[3px] border border-brand-border px-4 py-2 text-sm font-medium text-brand-foreground hover:bg-brand-surface-muted transition-colors"
                >
                  {t("legacy.bookings.details.actions.back")}
                </button>
                <button
                  onClick={handleCancel}
                  disabled={cancelBooking.isPending}
                  className="rounded-[3px] bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {cancelBooking.isPending
                    ? t("legacy.bookings.details.actions.canceling")
                    : t("legacy.bookings.details.actions.confirmCancel")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
