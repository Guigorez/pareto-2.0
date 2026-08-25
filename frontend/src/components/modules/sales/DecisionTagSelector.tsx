'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { useDecisionTags } from '@/hooks/use-decision-tags';
import { useProductDecisions } from '@/hooks/use-product-decisions';
import { Tag, Trash2, Check, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DecisionTagSelectorProps {
  productId: string;
  defaultDecision?: string;
  defaultVariant?: 'green' | 'blue' | 'purple' | 'red' | 'neutral';
}

const DEFAULT_VARIANTS: Record<string, 'green' | 'blue' | 'purple' | 'red' | 'neutral'> = {
  Escalar: 'green',
  Aumentar: 'blue',
  Manter: 'purple',
  Reduzir: 'neutral',
  Pausar: 'red',
};

const getBadgeClasses = (variant: string) => {
  switch (variant) {
    case 'green': return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50/70 text-emerald-600 border border-emerald-500/80 hover:bg-emerald-100/70 transition-colors';
    case 'blue': return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50/70 text-blue-600 border border-blue-400/80 hover:bg-blue-100/70 transition-colors';
    case 'purple': return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-purple-50/70 text-purple-600 border border-purple-400/80 hover:bg-purple-100/70 transition-colors';
    case 'red': return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50/70 text-rose-600 border border-rose-400/80 hover:bg-rose-100/70 transition-colors';
    case 'neutral':
    default: return 'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50/70 text-slate-600 border border-slate-300 hover:bg-slate-100/70 transition-colors';
  }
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
        className="focus:outline-none rounded-full transition-transform hover:scale-[1.03] active:scale-[0.98] cursor-pointer flex items-center gap-1 group"
        title="Clique para trocar ou remover a tag"
      >
        {currentLabel ? (
          <Badge className={getBadgeClasses(currentVariant)} variant="secondary">{currentLabel}</Badge>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-600 border border-dashed border-slate-300 rounded-full px-2 py-0.5 bg-slate-50 transition-colors">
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
          className="w-48 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400 tracking-wider border-b border-slate-100 mb-1 flex items-center gap-1">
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
                    isSelected ? "bg-slate-100 text-slate-900 font-semibold" : "hover:bg-slate-50 text-slate-700"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Badge className={getBadgeClasses(tag.variant)} variant="secondary">{tag.label}</Badge>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-slate-600" />}
                </button>
              );
            })}
          </div>

          {currentLabel && (
            <>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={handleRemoveTag}
                className="flex items-center gap-2 w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left"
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
