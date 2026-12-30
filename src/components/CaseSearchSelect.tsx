import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, Check, X, Filter } from 'lucide-react';

interface CaseSearchSelectProps {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  allOptionLabel?: string;
  variant?: 'form' | 'filter';
  placeholder?: string;
}

export const CaseSearchSelect: React.FC<CaseSearchSelectProps> = ({
  value,
  options,
  onChange,
  allOptionLabel,
  variant = 'form',
  placeholder = 'Search case or charge...',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearchQuery('');
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const optionsWithoutOthers = useMemo(
    () => options.filter((item) => item !== 'OTHERS'),
    [options]
  );

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return optionsWithoutOthers;

    // Multi-word matching so queries like "homicide damage" or "slight physical" match easily
    const tokens = q.split(/\s+/).filter(Boolean);
    return optionsWithoutOthers.filter((item) => {
      const lower = item.toLowerCase();
      return tokens.every((token) => lower.includes(token));
    });
  }, [optionsWithoutOthers, searchQuery]);

  const hasOthersOption = options.includes('OTHERS');
  const isFilterMode = variant === 'filter';
  const isAllSelected = Boolean(allOptionLabel && (!value || value === 'All'));
  const hasSelection = isAllSelected || Boolean(value);
  const displayLabel = isAllSelected
    ? allOptionLabel
    : value || 'Select Offense / Charge...';

  const handleSelect = (selected: string) => {
    onChange(selected);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title={displayLabel}
        className={
          isFilterMode
            ? `w-full px-3 py-2 rounded-xl border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/30 shadow-inner cursor-pointer flex items-center justify-between gap-2 text-left transition-all ${
                !isAllSelected
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                  : 'bg-slate-50 dark:bg-slate-950/80 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200'
              }`
            : 'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-950 shadow-xs cursor-pointer flex items-center justify-between gap-2 text-left transition-all'
        }
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isFilterMode && (
            <Filter
              className={`w-3.5 h-3.5 shrink-0 ${
                !isAllSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
              }`}
            />
          )}
          <span
            className={
              isFilterMode
                ? 'truncate'
                : `leading-snug break-words ${!hasSelection ? 'text-slate-400 dark:text-slate-500 font-medium' : ''}`
            }
          >
            {displayLabel}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {isFilterMode && !isAllSelected && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange('All');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('All');
                }
              }}
              className="p-0.5 rounded hover:bg-blue-200/70 dark:hover:bg-blue-900 text-blue-600 dark:text-blue-300"
              title="Clear case filter"
              aria-label="Clear case filter"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-500' : ''
            }`}
          />
        </span>
      </button>

      {/* Searchable Dropdown Popover */}
      {isOpen && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 z-[60] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-fade-in ${
            isFilterMode ? 'min-w-[300px] sm:min-w-[340px]' : ''
          }`}
        >
          {/* Search Input Header */}
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredOptions.length > 0) {
                      handleSelect(filteredOptions[0]);
                    } else if (hasOthersOption) {
                      handleSelect('OTHERS');
                    } else if (allOptionLabel) {
                      handleSelect('All');
                    }
                  }
                }}
                placeholder={placeholder}
                className="w-full pl-8 pr-20 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="absolute right-2.5 flex items-center gap-1">
                <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 pointer-events-none">
                  {filteredOptions.length}
                </span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    aria-label="Clear case search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            </div>
          </div>

          {/* All option when in filter mode */}
          {allOptionLabel && (
            <div className="p-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
              <button
                type="button"
                role="option"
                aria-selected={isAllSelected}
                onClick={() => handleSelect('All')}
                className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isAllSelected
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{allOptionLabel}</span>
                {isAllSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          )}

          {/* Scrollable Matches */}
          <div className="max-h-60 overflow-y-auto py-1 scrollbar-thin">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((item) => {
                const isSelected = value === item;
                return (
                  <button
                    key={item}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(item)}
                    className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm leading-snug flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 font-bold dark:bg-blue-950/70 dark:text-blue-300'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    <span className="break-words">{item}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                No matching case found for "{searchQuery}".
                {hasOthersOption && !isFilterMode && (
                  <>
                    {' '}Use <strong>OTHERS</strong> below to type manually.
                  </>
                )}
              </div>
            )}
          </div>

          {/* Pinned 'OTHERS' Option */}
          {hasOthersOption && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-1">
              <button
                type="button"
                role="option"
                aria-selected={value === 'OTHERS'}
                onClick={() => handleSelect('OTHERS')}
                className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  value === 'OTHERS'
                    ? 'bg-blue-600 text-white'
                    : 'text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/50'
                }`}
              >
                <span>
                  {isFilterMode ? 'OTHERS (Custom / Non-standard)' : 'OTHERS (Enter custom case manually)'}
                </span>
                {value === 'OTHERS' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
