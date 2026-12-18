"use client";

import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./card";

// ============================================
// KanbanBoard - Container principal do Kanban
// ============================================
interface KanbanBoardProps {
  children: ReactNode;
  className?: string;
}

export function KanbanBoard({ children, className = "" }: KanbanBoardProps) {
  return (
    <div className={`flex gap-4 overflow-x-auto h-full w-full pb-2 items-stretch ${className}`}>
      {children}
    </div>
  );
}

// ============================================
// KanbanColumn - Coluna do Kanban
// ============================================
interface KanbanColumnProps {
  title: string;
  count: number;
  children: ReactNode;
  color?: string;
  className?: string;
  columnId: string;
  onDrop?: (columnId: string) => void;
  onDragOver?: (e: React.DragEvent) => void;
}

export function KanbanColumn({ 
  title, 
  count, 
  children, 
  color = "bg-brand-surface-muted text-brand-foreground border-brand-border",
  className = "",
  columnId,
  onDrop,
  onDragOver,
}: KanbanColumnProps) {
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (onDragOver) onDragOver(e);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (onDrop) onDrop(columnId);
  };

  return (
    <div 
      className={`flex-1 min-w-[260px] h-full flex flex-col ${className}`}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <Card className="h-full flex flex-col transition-colors duration-200 border-brand-border bg-brand-surface/70 shadow-xs rounded-[3px]">
        <CardHeader className="pb-3 p-3.5 flex-shrink-0 border-b border-brand-border bg-brand-surface-highlight/40 rounded-t-[3px]">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xs font-mono font-bold uppercase tracking-wider text-brand-foreground truncate pr-2">
              {title}
            </CardTitle>
            <span className={`font-mono text-[11px] px-2 py-0.5 rounded-[2px] font-medium border ${color}`}>
              {count}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-3 overflow-y-auto flex-1 min-h-[180px] bg-brand-background/30">
          {children}
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================
// KanbanCard - Card individual do Kanban
// ============================================
interface KanbanCardProps {
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
  isDragging?: boolean;
}

export function KanbanCard({ 
  onClick, 
  children, 
  className = "",
  draggable = true,
  onDragStart,
  onDragEnd,
  isDragging = false,
}: KanbanCardProps) {
  return (
    <Card 
      className={`cursor-move bg-brand-surface border-brand-border hover:border-brand-primary/50 hover:shadow-md transition-all duration-150 rounded-[3px] ${
        isDragging ? 'opacity-50 scale-95 rotate-1 border-brand-primary shadow-lg' : 'hover:-translate-y-0.5'
      } ${className}`}
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <CardContent className="p-3.5">
        {children}
      </CardContent>
    </Card>
  );
}

// ============================================
// KanbanEmptyState - Estado vazio da coluna
// ============================================
interface KanbanEmptyStateProps {
  message?: string;
  className?: string;
}

export function KanbanEmptyState({ 
  message = "Nenhum item", 
  className = "" 
}: KanbanEmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center text-xs text-brand-muted py-12 px-4 border border-dashed border-brand-border/60 rounded-[3px] bg-brand-surface/20 text-center font-mono ${className}`}>
      <span>{message}</span>
    </div>
  );
}
