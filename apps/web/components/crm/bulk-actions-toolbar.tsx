"use client";

import { useState } from "react";
import { Button } from "@flowforge/ui";
import { X, Check } from "lucide-react";

interface BulkActionsToolbarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onUpdateStatus?: (status: string) => void;
  onUpdateOwner?: (ownerId: string) => void;
  statusOptions?: Array<{ value: string; label: string }>;
  ownerOptions?: Array<{ value: string; label: string }>;
  isLoading?: boolean;
}

export function BulkActionsToolbar({
  selectedCount,
  onClearSelection,
  onUpdateStatus,
  onUpdateOwner,
  statusOptions = [],
  ownerOptions = [],
  isLoading = false,
}: BulkActionsToolbarProps) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showOwnerMenu, setShowOwnerMenu] = useState(false);

  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-blue-600 text-white p-4 shadow-lg z-40">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="font-semibold">{selectedCount} selecionado(s)</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClearSelection}
            className="text-white hover:bg-blue-700"
          >
            <X className="w-4 h-4 mr-2" />
            Limpar
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {onUpdateStatus && statusOptions.length > 0 && (
            <div className="relative">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowStatusMenu(!showStatusMenu)}
                className="text-white hover:bg-blue-700"
              >
                Alterar Status
              </Button>
              {showStatusMenu && (
                <div className="absolute bottom-full right-0 mb-2 bg-white text-gray-900 rounded-md shadow-lg min-w-48 z-50">
                  {statusOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => {
                        onUpdateStatus(option.value);
                        setShowStatusMenu(false);
                      }}
                      disabled={isLoading}
                      className="w-full text-left px-4 py-2 hover:bg-gray-100 disabled:opacity-50"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {onUpdateOwner && ownerOptions.length > 0 && (
            <div className="relative">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowOwnerMenu(!showOwnerMenu)}
                className="text-white hover:bg-blue-700"
              >
                Alterar Responsável
              </Button>
              {showOwnerMenu && (
                <div className="absolute bottom-full right-0 mb-2 bg-white text-gray-900 rounded-md shadow-lg min-w-48 z-50 max-h-64 overflow-y-auto">
                  {ownerOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => {
                        onUpdateOwner(option.value);
                        setShowOwnerMenu(false);
                      }}
                      disabled={isLoading}
                      className="w-full text-left px-4 py-2 hover:bg-gray-100 disabled:opacity-50"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
