'use client';

import { useState, useRef, useEffect } from 'react';
import { Textarea } from '@flowforge/ui';

import { useI18n } from '@/providers/i18n-provider';

interface PromptEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  availableVariables?: Record<string, any>;
  className?: string;
}

export function PromptEditor({
  value,
  onChange,
  placeholder,
  rows = 4,
  availableVariables = {},
  className = '',
}: PromptEditorProps) {
  const { t } = useI18n();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [cursorPosition, setCursorPosition] = useState(0);
  const [suggestionPosition, setSuggestionPosition] = useState({ top: 0, left: 0 });
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const variableNames = Object.keys(availableVariables);

  // Detecta quando o usuário digita {{ para mostrar sugestões
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const cursorPos = e.target.selectionStart;
    
    onChange(newValue);
    setCursorPosition(cursorPos);

    // Verifica se está digitando uma variável
    const textBeforeCursor = newValue.substring(0, cursorPos);
    const match = textBeforeCursor.match(/\{\{(\w*)$/);

    if (match) {
      const searchTerm = match[1].toLowerCase();
      const filtered = variableNames.filter((varName) =>
        varName.toLowerCase().includes(searchTerm)
      );

      if (filtered.length > 0) {
        setSuggestions(filtered);
        setSelectedIndex(0);
        setShowSuggestions(true);
        
        // Calcula posição do autocomplete
        if (textareaRef.current) {
          const textarea = textareaRef.current;
          const textBeforeMatch = textBeforeCursor.substring(0, match.index);
          const lines = textBeforeMatch.split('\n');
          const currentLine = lines.length;
          const currentCol = lines[lines.length - 1].length;
          
          // Aproximação da posição (pode ser ajustada)
          const lineHeight = 20;
          const charWidth = 8;
          
          setSuggestionPosition({
            top: currentLine * lineHeight,
            left: currentCol * charWidth,
          });
        }
      } else {
        setShowSuggestions(false);
      }
    } else {
      setShowSuggestions(false);
    }
  };

  // Navega pelas sugestões com teclado
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showSuggestions) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      insertSuggestion(suggestions[selectedIndex]);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  // Insere a sugestão selecionada
  const insertSuggestion = (varName: string) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const textBeforeCursor = value.substring(0, cursorPosition);
    const textAfterCursor = value.substring(cursorPosition);
    
    // Remove o {{ parcial e adiciona a variável completa
    const match = textBeforeCursor.match(/\{\{(\w*)$/);
    if (match) {
      const beforeMatch = textBeforeCursor.substring(0, match.index);
      const newValue = `${beforeMatch}{{${varName}}}${textAfterCursor}`;
      const newCursorPos = beforeMatch.length + varName.length + 4; // 4 = {{ + }}
      
      onChange(newValue);
      setShowSuggestions(false);
      
      // Reposiciona o cursor
      setTimeout(() => {
        textarea.setSelectionRange(newCursorPos, newCursorPos);
        textarea.focus();
      }, 0);
    }
  };

  return (
    <div className="relative">
      <Textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
        className={`font-mono ${className}`}
      />

      {/* Autocomplete Dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <div
          className="absolute z-50 bg-white border border-gray-300 rounded-md shadow-lg max-h-48 overflow-y-auto"
          style={{
            top: `${suggestionPosition.top + 24}px`,
            left: `${suggestionPosition.left}px`,
            minWidth: '200px',
          }}
        >
          {suggestions.map((varName, index) => (
            <div
              key={varName}
              className={`px-3 py-2 cursor-pointer text-sm ${
                index === selectedIndex
                  ? 'bg-blue-500 text-white'
                  : 'hover:bg-gray-100 text-gray-800'
              }`}
              onClick={() => insertSuggestion(varName)}
              onMouseEnter={() => setSelectedIndex(index)}
            >
              <div className="flex items-center justify-between">
                <code className="font-mono font-semibold">{varName}</code>
                {availableVariables[varName] && (
                  <span className={`text-xs ml-2 ${index === selectedIndex ? 'text-blue-100' : 'text-gray-500'}`}>
                    {String(availableVariables[varName]).substring(0, 20)}
                    {String(availableVariables[varName]).length > 20 ? '...' : ''}
                  </span>
                )}
              </div>
            </div>
          ))}
          
          <div className="px-3 py-1 bg-gray-50 border-t border-gray-200 text-xs text-gray-600">
            {t('workflows.editor.promptEditor.shortcuts')}
          </div>
        </div>
      )}

      {/* Hint */}
      {variableNames.length > 0 && !showSuggestions && (
        <p className="text-xs text-gray-500 mt-1">
          {t('workflows.editor.promptEditor.hintPrefix')}{' '}
          <code className="bg-gray-100 px-1 rounded">{'{{'}</code>{' '}
          {t('workflows.editor.promptEditor.hintSuffix')}
        </p>
      )}
    </div>
  );
}
