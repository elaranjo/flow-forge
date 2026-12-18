'use client';

import { useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { Input } from '@flowforge/ui';
import { nodeCategories, getNodeDefinition } from '@/lib/workflow-builder/node-definitions';
import { cn } from '@flowforge/ui/lib/utils';
import { useI18n } from '@/providers/i18n-provider';

interface NodePaletteProps {
  onAddNode: (nodeType: string, nodeDefinition: any) => void;
}

export function NodePalette({ onAddNode }: NodePaletteProps) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<string[]>(['crm']);

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const filteredCategories = nodeCategories.map((category) => ({
    ...category,
    nodes: category.nodes.filter(
      (node) =>
        node.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        node.description.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter((category) => category.nodes.length > 0);

  return (
    <div className="w-64 border-r border-brand-border bg-brand-surface-muted overflow-y-auto">
      <div className="p-4 border-b border-brand-border">
        <h3 className="text-sm font-semibold text-brand-foreground mb-3">
          {t('legacy.workflows.builder.nodeLibrary')}
        </h3>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-brand-muted" />
          <Input
            placeholder={t('legacy.workflows.builder.searchNodes')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <div className="p-2">
        {filteredCategories.map((category) => {
          const isExpanded = expandedCategories.includes(category.id);
          
          return (
            <div key={category.id} className="mb-2">
              <button
                type="button"
                onClick={() => toggleCategory(category.id)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md hover:bg-brand-surface transition-colors"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-brand-foreground">
                  <span>{category.icon}</span>
                  <span>{category.label}</span>
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-brand-muted transition-transform',
                    isExpanded ? 'rotate-180' : ''
                  )}
                />
              </button>

              {isExpanded && (
                <div className="mt-1 space-y-1 pl-2">
                  {category.nodes.map((node) => (
                    <button
                      key={node.type}
                      type="button"
                      onClick={() => onAddNode(node.type, node)}
                      className="w-full flex items-start gap-2 px-3 py-2 rounded-md hover:bg-brand-surface transition-colors text-left"
                    >
                      <span className="text-base mt-0.5">{node.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-brand-foreground">
                          {node.label}
                        </div>
                        <div className="text-xs text-brand-muted line-clamp-2">
                          {node.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
