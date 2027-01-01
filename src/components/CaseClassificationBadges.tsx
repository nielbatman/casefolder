import React from 'react';
import type { CrimeClassification } from '../types/case';

interface CaseClassificationBadgesProps {
  title?: string;
  category?: string;
  caseStage?: string;
  crimeClassification?: CrimeClassification;
  modus?: string | null;
  className?: string;
}

export const CaseClassificationBadges: React.FC<CaseClassificationBadgesProps> = ({
  title,
  category,
  caseStage,
  crimeClassification,
  modus,
  className = '',
}) => {
  const normalizedCategory = category?.trim().toLowerCase() || '';
  const showCategory =
    Boolean(normalizedCategory) &&
    normalizedCategory !== 'others' &&
    (!title || normalizedCategory !== title.trim().toLowerCase());
  const cleanModus = modus?.trim() || '';
  const stageDisplay = (() => {
    const raw = caseStage?.trim() || '';
    if (!raw) return '';
    const parts = raw.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
    if (parts.length <= 1) return raw;
    return new Set(parts).size === 1 ? parts[0] : parts.join(' | ');
  })();

  if (!showCategory && !stageDisplay && !crimeClassification && !cleanModus) return null;

  const formatClassificationLabel = (cls: CrimeClassification) => {
    if (cls === 'Index Crime') return 'Index';
    if (cls === 'Non-Index Crime') return 'Non-Index';
    return cls;
  };

  return (
    <div className={`flex flex-wrap items-center gap-1.5 text-[11px] leading-tight ${className}`}>
      {showCategory && (
        <span className="font-semibold text-amber-700 dark:text-amber-300">
          {category}
        </span>
      )}
      {showCategory && (stageDisplay || crimeClassification || cleanModus) && (
        <span className="text-slate-300 dark:text-slate-600">•</span>
      )}
      {stageDisplay && (
        <span className="font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
          {stageDisplay}
        </span>
      )}
      {stageDisplay && (crimeClassification || cleanModus) && (
        <span className="text-slate-300 dark:text-slate-600">•</span>
      )}
      {crimeClassification && (
        <span
          title={crimeClassification}
          className={`font-semibold whitespace-nowrap ${
            crimeClassification === 'Index Crime'
              ? 'text-rose-600 dark:text-rose-400'
              : crimeClassification === 'Vehicular Incident'
              ? 'text-sky-600 dark:text-sky-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {formatClassificationLabel(crimeClassification)}
        </span>
      )}
      {crimeClassification && cleanModus && (
        <span className="text-slate-300 dark:text-slate-600">•</span>
      )}
      {cleanModus && (
        <span
          title={`Modus: ${cleanModus}`}
          className="font-semibold text-violet-700 dark:text-violet-300"
        >
          Modus: {cleanModus}
        </span>
      )}
    </div>
  );
};
