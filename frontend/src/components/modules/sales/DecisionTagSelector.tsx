'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { TagBadge } from '@/components/ui/tag-badge';
import { useDecisionTags } from '@/hooks/use-decision-tags';
import { useProductDecisions } from '@/hooks/use-product-decisions';
import { Tag, Trash2, Check, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DecisionTagSelectorProps {
  productId: string;
  defaultDecision?: string;
  defaultVariant?: 'green' | 'blue' | 'purple' | 'red' | 'neutral';
}

type DecisionTagVariant = NonNullable<DecisionTagSelectorProps['defaultVariant']>;

const DECISION_TAG_COLORS: Record<DecisionTagVariant, string | null> = {
  green: '#10b981',
  blue: '#3b82f6',
  purple: '#8b5cf6',
  red: '#f43f5e',
  neutral: null,
};

const DEFAULT_VARIANTS: Record<string, 'green' | 'blue' | 'purple' | 'red' | 'neutral'> = {
  Escalar: 'green',
  Aumentar: 'blue',
  Manter: 'purple',
  Reduzir: 'neutral',
  Pausar: 'red',
};

export function DecisionTagSelector({
  productId,
  defaultDecision,
  defaultVariant,
}: DecisionTagSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { tags } = useDecisionTags();
  const { decisions, setProductDecision } = useProductDecisions();

  const savedDecision = decisions[productId];

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + window.scrollY + 4,
        left: Math.max(8, rect.left + window.scrollX),
      });
    }
  };

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      function handleScrollOrResize() {
        updateCoords();
      }
      function handleClickOutside(event: MouseEvent) {
        if (
          dropdownRef.current &&
          !dropdownRef.current.contains(event.target as Node) &&
          buttonRef.current &&
          !buttonRef.current.contains(event.target as Node)
        ) {
          setIsOpen(false);
        }
      }
      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
      document.addEventListener('mousedown', handleClickOutside);

      return () => {
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [isOpen]);

  let currentLabel: string | null = null;
  let currentVariant: 'green' | 'blue' | 'purple' | 'red' | 'neutral' = defaultVariant || 'purple';

  if (savedDecision === 'NONE') {
    currentLabel = null;
  } else if (savedDecision) {
    currentLabel = savedDecision;
    const foundTag = tags.find(t => t.label.toLowerCase() === savedDecision.toLowerCase());
    if (foundTag) {
      currentVariant = foundTag.variant;
    } else {
      currentVariant = DEFAULT_VARIANTS[savedDecision] || 'neutral';
    }
  } else if (defaultDecision) {
    currentLabel = defaultDecision;
    const foundTag = tags.find(t => t.label.toLowerCase() === defaultDecision.toLowerCase());
    if (foundTag) {
      currentVariant = foundTag.variant;
    } else {
      currentVariant = DEFAULT_VARIANTS[defaultDecision] || 'neutral';
    }
  }

  const handleSelectTag = (tagLabel: string) => {
    setProductDecision(productId, tagLabel);
    setIsOpen(false);
  };

  const handleRemoveTag = () => {
    setProductDecision(productId, 'NONE');
    setIsOpen(false);
  };

  // Keyboard shortcut listener when menu is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Numbers 1 to 5 to quick select
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= tags.length) {
        e.preventDefault();
        handleSelectTag(tags[num - 1].label);
        return;
      }
      // Backspace or Delete to remove tag
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleRemoveTag();
        return;
      }
      // Escape to close
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, tags]);

  return (
    <div className="inline-block text-left">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="focus:outline-none rounded-md transition-transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer flex items-center gap-1 group"
        title="Clique para trocar ou remover a tag"
      >
        {currentLabel ? (
          <TagBadge color={DECISION_TAG_COLORS[currentVariant]} className="px-2 text-[11px] font-bold">
            {currentLabel}
          </TagBadge>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground border border-dashed border-border rounded-md px-2 py-0.5 bg-muted/20 hover:bg-muted/40 transition-colors">
            <Plus className="w-3 h-3" /> Tag
          </span>
        )}
      </button>

      {isOpen && mounted && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'absolute',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            zIndex: 9999,
          }}
          className="w-56 bg-popover/95 backdrop-blur-md border border-border/80 text-popover-foreground rounded-2xl shadow-2xl shadow-black/8 dark:shadow-black/40 p-1.5 animate-in fade-in zoom-in-95 duration-100 select-none outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header com Paleta Rápida de Swatches (Estado 3 do Mockup) */}
          <div className="flex items-center justify-between px-2 py-1.5 pb-2 border-b border-border/60 -mx-1.5 mb-1.5">
            <div className="flex items-center gap-1.5">
              <Tag className="w-3 h-3 text-muted-foreground/70" />
              <span className="text-[11px] font-semibold text-muted-foreground">Decisão ADS</span>
            </div>
            {/* Swatches rápidos */}
            <div className="flex items-center gap-1">
              {tags.map((tag) => {
                const isSelected = currentLabel?.toLowerCase() === tag.label.toLowerCase();
                const color = DECISION_TAG_COLORS[tag.variant] || '#94a3b8';
                return (
                  <button
                    key={`swatch-${tag.id}`}
                    type="button"
                    onClick={() => handleSelectTag(tag.label)}
                    title={`${tag.label}`}
                    style={{ backgroundColor: color }}
                    className={cn(
                      "size-3 rounded-full transition-transform hover:scale-125 cursor-pointer ring-offset-background",
                      isSelected && "ring-2 ring-primary ring-offset-1 scale-110"
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* Lista de Opções com Atalhos e Checkmark Ativo */}
          <div className="flex flex-col gap-0.5">
            {tags.map((tag, index) => {
              const isSelected = currentLabel?.toLowerCase() === tag.label.toLowerCase();
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => handleSelectTag(tag.label)}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors text-left cursor-pointer",
                    isSelected
                      ? "bg-muted text-foreground font-semibold"
                      : "text-foreground/90 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 text-foreground stroke-[2.25]" />
                    ) : (
                      <span className="w-3.5" />
                    )}
                    <TagBadge color={DECISION_TAG_COLORS[tag.variant]} className="px-2 text-[11px] font-bold">
                      {tag.label}
                    </TagBadge>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight ml-auto">
                    ⌘{index + 1}
                  </span>
                </button>
              );
            })}
          </div>

          {currentLabel && (
            <>
              <div className="my-1.5 -mx-1.5 border-t border-border/60" />
              <button
                type="button"
                onClick={handleRemoveTag}
                className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 dark:hover:bg-rose-500/20 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover Tag</span>
                </div>
                <span className="text-[10px] font-mono text-rose-500/70 tracking-tight">
                  ⌫
                </span>
              </button>
            </>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
