import React, { useState } from 'react';
import type { CaseRecord, CaseStatus } from '../types/case';
import { formatFileSize } from '../utils/pdfGenerator';
import { exportSingleCaseDocket } from '../utils/exportUtils';
import { CaseClassificationBadges } from './CaseClassificationBadges';
import { 
  FileText, 
  Eye, 
  Edit3, 
  Trash2, 
  Download,
  Calendar, 
  User, 
  Shield, 
  FolderKanban,
  AlertTriangle
} from 'lucide-react';

interface CaseCardProps {
  record: CaseRecord;
  onViewPdf: (caseRecord: CaseRecord) => void;
  onEditCase: (caseRecord: CaseRecord) => void;
  onDeleteCase: (caseRecord: CaseRecord) => void;
  onExportCase?: (caseRecord: CaseRecord) => void;
  onRestoreCase?: (caseRecord: CaseRecord) => void;
  isTrashView?: boolean;
  canModify: boolean;
  isOwn: boolean;
}

export const CaseCard: React.FC<CaseCardProps> = ({
  record,
  onViewPdf,
  onEditCase,
  onDeleteCase,
  onExportCase,
  canModify,
  isOwn,
}) => {
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!canModify) return;
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!canModify || touchStartX === null) return;
    const currentX = e.touches[0].clientX;
    const diff = currentX - touchStartX;
    if (diff < 0 && diff > -120) {
      setSwipeOffset(diff);
    } else if (diff >= 0) {
      setSwipeOffset(0);
    }
  };

  const handleTouchEnd = () => {
    if (swipeOffset < -60) {
      setSwipeOffset(-80);
    } else {
      setSwipeOffset(0);
    }
    setTouchStartX(null);
  };

  const getStatusBadge = (status: CaseStatus) => {
    switch (status) {
      case 'Under Investigation':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 shadow-xs dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            Under Investigation
          </span>
        );
      case 'Cleared':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-300 shadow-xs dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Cleared
          </span>
        );
      case 'Amicably Settled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-700 border border-violet-300 shadow-xs dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
            Amicably Settled
          </span>
        );
      case 'Solved':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-300 shadow-xs dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Solved
          </span>
        );
    }
  };

  const getStatusAccent = (status: CaseStatus) => {
    switch (status) {
      case 'Under Investigation':
        return 'from-amber-400 to-orange-500';
      case 'Cleared':
        return 'from-sky-400 to-blue-500';
      case 'Amicably Settled':
        return 'from-violet-400 to-purple-500';
      case 'Solved':
      default:
        return 'from-emerald-400 to-teal-500';
    }
  };

  const getSuspectBadge = (status?: string) => {
    if (!status) return null;
    if (status.includes('Arrested') || status.includes('Detained')) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[8px] leading-none font-bold uppercase px-1 py-[2px] rounded bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
          <span className="w-1 h-1 rounded-full bg-emerald-600" />
          {status}
        </span>
      );
    }
    if (status.includes('At Large')) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[8px] leading-none font-bold uppercase px-1 py-[2px] rounded bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
          <AlertTriangle className="w-2 h-2 text-amber-600" />
          At Large
        </span>
      );
    }
    return (
      <span className="inline-flex items-center text-[8px] leading-none font-mono uppercase px-1 py-[2px] rounded bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
        {status}
      </span>
    );
  };

  const primaryPdf = record.pdf_attachments && record.pdf_attachments.length > 0 ? record.pdf_attachments[0] : null;

  return (
    <div className="relative overflow-hidden rounded-2xl group card-hover-lift">
      {/* Background reveal action for mobile swipe */}
      {canModify && (
        <div className="absolute inset-y-0 right-0 w-20 bg-rose-900/60 flex items-center justify-center gap-2 pr-2">
          <button
            onClick={() => onDeleteCase(record)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-rose-300 cursor-pointer"
            aria-label="Delete via swipe"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Card Body */}
      <div
        style={{ transform: `translateX(${swipeOffset}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative bg-white/95 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 rounded-2xl flex flex-col justify-between transition-all duration-300 hover:border-blue-400/80 dark:hover:border-blue-600/80 shadow-md hover:shadow-xl overflow-hidden"
      >
        {/* Top vibrant status line */}
        <div className={`h-1.5 w-full bg-gradient-to-r ${getStatusAccent(record.status)}`} />

        <div className="p-4 sm:p-5">
          {/* Top metadata row */}
          <div className="flex items-center justify-between gap-2 mb-3">
            {['N/A', 'NA', 'NONE', 'SETTLED', 'NO DOCKET', ''].includes(
              (record.case_id || '').trim().toUpperCase()
            ) ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-400">
                <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                {record.case_id?.trim() || 'N/A'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 dark:bg-blue-950/60 dark:border-blue-800 dark:text-blue-300 shadow-xs">
                <FolderKanban className="w-3.5 h-3.5 text-blue-600" />
                {record.case_id}
              </span>
            )}
            <div>{getStatusBadge(record.status)}</div>
          </div>

          {/* Title & Charge */}
          <h3 className="font-extrabold text-sm leading-snug text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2 mb-1">
            {record.title}
          </h3>

          {/* Category, Stage, Classification & Modus Chips */}
          <CaseClassificationBadges
            title={record.title}
            category={record.category}
            caseStage={record.case_stage}
            crimeClassification={record.crime_classification}
            modus={record.modus}
            className="mb-2.5"
          />

          {/* Incident Details Summary */}
          {record.summary && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mb-3 leading-relaxed">
              {record.summary}
            </p>
          )}

          {/* Key Facts list */}
          <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 mb-4 bg-slate-50 dark:bg-slate-950/50 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800/60 shadow-inner">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                <Calendar className="w-3.5 h-3.5 text-blue-500" /> Date Committed:
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                {record.date_committed}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                <User className="w-3.5 h-3.5 text-slate-400" /> Victim:
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-1 max-w-[170px] text-right">
                {record.victim_name}
              </span>
            </div>
            {(record.suspect_name || record.suspect_status) && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 font-medium flex-shrink-0">Suspect:</span>
                <div className="flex flex-col items-end gap-0.5 min-w-0 max-w-[185px]">
                  <span
                    className="font-semibold text-slate-800 dark:text-slate-300 line-clamp-1 text-right w-full"
                    title={record.suspect_name || 'Unidentified'}
                  >
                    {record.suspect_name || 'Unidentified'}
                  </span>
                  {record.suspect_status && getSuspectBadge(record.suspect_status)}
                </div>
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <span className="text-slate-500 flex items-center gap-1.5 font-medium flex-shrink-0 pt-0.5">
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> CCPS IOC:
              </span>
              <span className="font-bold text-blue-700 dark:text-blue-300 line-clamp-2 max-w-[180px] text-right text-xs" title={record.ioc_name}>
                {record.ioc_name}
              </span>
            </div>
            {(record.created_by_email || isOwn) && (
              <div className="flex items-center justify-between pt-0.5 border-t border-slate-200/60 dark:border-slate-800/60">
                <span className="text-slate-500 font-medium">Uploader:</span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[170px]">
                  {isOwn ? 'You' : record.created_by_email?.split('@')[0]}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-3 sm:px-5 sm:py-3.5 bg-slate-50/70 dark:bg-slate-950/70 border-t border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-2">
          {/* PDF Viewer Button */}
          {primaryPdf ? (
            <button
              type="button"
              disabled={!canModify}
              onClick={() => canModify && onViewPdf(record)}
              className={`flex-1 min-h-[38px] flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-xs ${
                canModify
                  ? 'bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border-blue-200/90 hover:border-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-600 dark:text-blue-300 active:scale-[0.98] cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-50 cursor-not-allowed'
              }`}
              title={canModify ? 'Preview PDF Docket' : 'Only the uploader or an Admin can view this file'}
            >
              <Eye className="w-4 h-4" />
              <span>
                {canModify
                  ? record.pdf_attachments.length > 1
                    ? `Preview PDFs (${record.pdf_attachments.length} files)`
                    : `Preview PDF (${formatFileSize(primaryPdf.size)})`
                  : 'Restricted PDF'}
              </span>
            </button>
          ) : (
            <span className="text-xs text-slate-400 italic py-1">No attachments</span>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canModify}
              onClick={() => {
                if (!canModify) return;
                if (typeof onExportCase === 'function') {
                  onExportCase(record);
                } else {
                  exportSingleCaseDocket(record);
                }
              }}
              className={`p-2 rounded-xl border transition-all shadow-xs ${
                canModify
                  ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white border-emerald-200/90 hover:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-600 dark:hover:text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-45 cursor-not-allowed'
              }`}
              title={canModify ? 'Download Case Folder PDF' : 'Only the uploader or an Admin can download this file'}
              aria-label="Download Case PDF"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canModify}
              onClick={() => canModify && onEditCase(record)}
              className={`p-2 rounded-xl border transition-all shadow-xs ${
                canModify
                  ? 'bg-amber-50 text-amber-700 hover:bg-amber-500 hover:text-white border-amber-200/90 hover:border-amber-500 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 dark:hover:bg-amber-500 dark:hover:text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-45 cursor-not-allowed'
              }`}
              title={canModify ? 'Edit Case Docket' : 'Only the uploader or an Admin can edit this case'}
              aria-label="Edit Case"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canModify}
              onClick={() => canModify && onDeleteCase(record)}
              className={`p-2 rounded-xl border transition-all shadow-xs ${
                canModify
                  ? 'bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white border-rose-200/90 hover:border-rose-600 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800 dark:hover:bg-rose-600 dark:hover:text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-45 cursor-not-allowed'
              }`}
              title={canModify ? 'Delete Case Docket' : 'Only the uploader or an Admin can delete this case'}
              aria-label="Delete Case"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

interface CaseGridProps {
  cases: CaseRecord[];
  onViewPdf: (caseRecord: CaseRecord) => void;
  onEditCase: (caseRecord: CaseRecord) => void;
  onDeleteCase: (caseRecord: CaseRecord) => void;
  onExportCase?: (caseRecord: CaseRecord) => void;
  onRestoreCase?: (caseRecord: CaseRecord) => void;
  isTrashView?: boolean;
  currentUserId?: string | null;
  isAdmin?: boolean;
}

export const CaseGrid: React.FC<CaseGridProps> = ({
  cases,
  onViewPdf,
  onEditCase,
  onDeleteCase,
  onExportCase,
  currentUserId,
  isAdmin = false,
}) => {
  if (cases.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl p-12 text-center shadow-lg shadow-slate-200/50 dark:shadow-none">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-800">
          <FileText className="w-7 h-7" />
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mb-1">
          No Case Dossiers Found
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
          Try adjusting your search queries, clearing status filters, or create a new case folder.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {cases.map((record) => {
        const isOwn = Boolean(currentUserId && record.created_by === currentUserId);
        const canModify = Boolean(isAdmin || isOwn);
        return (
          <CaseCard
            key={record.id}
            record={record}
            onViewPdf={onViewPdf}
            onEditCase={onEditCase}
            onDeleteCase={onDeleteCase}
            onExportCase={onExportCase}
            canModify={canModify}
            isOwn={isOwn}
          />
        );
      })}
    </div>
  );
};
