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
          className="w-48 bg-popover border border-border text-popover-foreground rounded-xl shadow-xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground tracking-wider border-b border-border/60 mb-1 flex items-center gap-1.5">
            <Tag className="w-3 h-3" /> Trocar Tag
          </div>

          <div className="flex flex-col gap-0.5 max-h-48 overflow-y-auto">
            {tags.map((tag) => {
              const isSelected = currentLabel?.toLowerCase() === tag.label.toLowerCase();
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => handleSelectTag(tag.label)}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors text-left",
                    isSelected ? "bg-muted text-foreground font-semibold" : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <TagBadge color={DECISION_TAG_COLORS[tag.variant]} className="px-2 text-[11px] font-bold">
                      {tag.label}
                    </TagBadge>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                </button>
              );
            })}
          </div>

          {currentLabel && (
            <>
              <div className="my-1 border-t border-border/60" />
              <button
                type="button"
                onClick={handleRemoveTag}
                className="flex items-center gap-2 w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors text-left"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover Tag
              </button>
            </>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
