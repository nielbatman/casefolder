import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { CaseRecord, CaseStatus, SortField, SortOrder } from '../types/case';
import { exportSingleCaseDocket } from '../utils/exportUtils';
import { CaseClassificationBadges } from './CaseClassificationBadges';
import {
  FileText,
  Eye,
  Edit3,
  Trash2,
  Download,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Calendar,
  Shield,
  FolderKanban,
  AlertTriangle,
  MoreHorizontal
} from 'lucide-react';

interface CaseTableProps {
  cases: CaseRecord[];
  onViewPdf: (caseRecord: CaseRecord) => void;
  onEditCase: (caseRecord: CaseRecord) => void;
  onDeleteCase: (caseRecord: CaseRecord) => void;
  onExportCase?: (caseRecord: CaseRecord) => void;
  onRestoreCase?: (caseRecord: CaseRecord) => void;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  isTrashView?: boolean;
  currentUserId?: string | null;
  isAdmin?: boolean;
}

export const CaseTable: React.FC<CaseTableProps> = ({
  cases,
  onViewPdf,
  onEditCase,
  onDeleteCase,
  onExportCase,
  sortField,
  sortOrder,
  onSort,
  currentUserId,
  isAdmin = false,
}) => {
  const [openMenu, setOpenMenu] = useState<{
    record: CaseRecord;
    top: number;
    left: number;
    openUpward: boolean;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuRef.current?.contains(target)) return;
      if (target?.closest('[data-action-menu-trigger]')) return;
      setOpenMenu(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    const handleScrollOrResize = () => {
      setOpenMenu(null);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [openMenu]);

  const handleToggleActionMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    record: CaseRecord
  ) => {
    if (openMenu?.record.id === record.id) {
      setOpenMenu(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 192;
    const estimatedHeight = 196;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));
    const top = openUpward ? rect.top - 6 : rect.bottom + 6;

    setOpenMenu({ record, top, left, openUpward });
  };

  const canModifyRecord = (record: CaseRecord) =>
    Boolean(isAdmin || (currentUserId && record.created_by === currentUserId));
  const getStatusBadge = (status: CaseStatus) => {
    switch (status) {
      case 'Under Investigation':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300/90 shadow-sm dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Under Investigation
          </span>
        );
      case 'Cleared':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-300/90 shadow-sm dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            Cleared
          </span>
        );
      case 'Amicably Settled':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-violet-50 text-violet-700 border border-violet-300/90 shadow-sm dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30">
            <span className="w-2 h-2 rounded-full bg-violet-500" />
            Amicably Settled
          </span>
        );
      case 'Solved':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-300/90 shadow-sm dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Solved
          </span>
        );
    }
  };

  const getSuspectBadge = (status?: string) => {
    if (!status) return null;
    if (status.includes('Arrested') || status.includes('Detained')) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
          {status}
        </span>
      );
    }
    if (status.includes('At Large')) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
          <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
          At Large
        </span>
      );
    }
    return (
      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-transparent">
        {status}
      </span>
    );
  };

  const getInitials = (name: string) => {
    if (!name) return 'V';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0].toUpperCase())
      .join('');
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-300 transition-colors" />;
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    );
  };

  if (cases.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl p-12 text-center shadow-lg shadow-slate-200/50 dark:shadow-none">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-800">
          <FileText className="w-7 h-7" />
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mb-1">
          No CCPS Case Folder Found
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
          No matching Caloocan City Police Station cases. Clear filters or create a new case docket using the button above.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/85 backdrop-blur-xl overflow-hidden shadow-lg shadow-slate-200/60 dark:shadow-none transition-all">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200/90 dark:border-slate-800/80 bg-slate-100/80 dark:bg-slate-950/80 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">

              <th scope="col" className="py-3.5 px-2.5 whitespace-nowrap">
                <button
                  onClick={() => onSort('case_id')}
                  className="flex items-center gap-1.5 group text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 cursor-pointer font-bold"
                >
                  <span>Docket No.</span>
                  {renderSortIcon('case_id')}
                </button>
              </th>

              <th scope="col" className="py-3.5 px-2.5 min-w-[160px]">
                <button
                  onClick={() => onSort('title')}
                  className="flex items-center gap-1.5 group text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 cursor-pointer font-bold"
                >
                  <span>Offense / Charge</span>
                  {renderSortIcon('title')}
                </button>
              </th>

              <th scope="col" className="py-3.5 px-2.5 whitespace-nowrap">
                <button
                  onClick={() => onSort('date_committed')}
                  className="flex items-center gap-1.5 group text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 cursor-pointer font-bold"
                >
                  <span>Date Committed</span>
                  {renderSortIcon('date_committed')}
                </button>
              </th>

              <th scope="col" className="py-3.5 px-2.5 min-w-[120px]">
                <span>Victim</span>
              </th>

              <th scope="col" className="py-3.5 px-2.5 min-w-[120px]">
                <span>Suspect</span>
              </th>

              <th scope="col" className="py-3.5 px-2.5 min-w-[140px]">
                <span>IOC</span>
              </th>

              <th scope="col" className="py-3.5 px-2.5 whitespace-nowrap">
                <button
                  onClick={() => onSort('status')}
                  className="flex items-center gap-1.5 group text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 cursor-pointer font-bold"
                >
                  <span>Status</span>
                  {renderSortIcon('status')}
                </button>
              </th>

              {/* Actions Column (Sticky on right to never get clipped on narrow screens) */}
              <th
                scope="col"
                className="py-3.5 px-2 text-center w-[64px] sticky right-0 xl:static bg-slate-100/95 dark:bg-slate-950/95 backdrop-blur-md z-20 shadow-[-10px_0_15px_-4px_rgba(15,23,42,0.06)] xl:shadow-none border-l xl:border-l-0 border-slate-200/80 dark:border-slate-800"
              >
                <span>Actions</span>
              </th>

            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {cases.map((record) => {
              const canModify = canModifyRecord(record);
              const isOwn = Boolean(currentUserId && record.created_by === currentUserId);
              return (
                <tr
                  key={record.id}
                  className="hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  {/* Case Docket No. & IRF No. */}
                  <td className="py-3.5 px-2.5 whitespace-nowrap">
                    {['N/A', 'NA', 'NONE', 'SETTLED', 'NO DOCKET', ''].includes(
                      (record.case_id || '').trim().toUpperCase()
                    ) ? (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-mono font-semibold text-xs">
                        <FolderKanban className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        <span>{record.case_id?.trim() || 'N/A'}</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/90 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-mono font-bold text-xs shadow-xs">
                        <FolderKanban className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{record.case_id}</span>
                      </div>
                    )}
                    {record.blotter_number && (
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1 pl-1">
                        {record.blotter_number}
                      </div>
                    )}
                  </td>

                  {/* Charge / Offense */}
                  <td className="py-3.5 px-2.5">
                    <div className="text-xs leading-snug font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {record.title}
                    </div>
                    <CaseClassificationBadges
                      title={record.title}
                      category={record.category}
                      caseStage={record.case_stage}
                      crimeClassification={record.crime_classification}
                      modus={record.modus}
                      className="mt-1"
                    />
                  </td>

                  {/* Date Committed */}
                  <td className="py-3.5 px-2.5 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap font-medium">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                      <span className="font-mono">{record.date_committed}</span>
                    </div>
                  </td>

                  {/* Complainant / Victim */}
                  <td className="py-3.5 px-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[10px] flex items-center justify-center flex-shrink-0 shadow-xs">
                        {getInitials(record.victim_name)}
                      </div>
                      <span className="line-clamp-1 font-semibold text-slate-800 dark:text-slate-200">
                        {record.victim_name}
                      </span>
                    </div>
                  </td>

                  {/* Suspect / Respondent */}
                  <td className="py-3.5 px-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <div>
                      <span className="line-clamp-1 font-semibold text-slate-800 dark:text-slate-200">
                        {record.suspect_name || 'Unidentified'}
                      </span>
                      {record.suspect_status && (
                        <div className="mt-1">
                          {getSuspectBadge(record.suspect_status)}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Assigned IOC */}
                  <td className="py-3.5 px-2.5 text-xs text-slate-700 dark:text-slate-200">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Shield className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-blue-700 dark:text-blue-300 block line-clamp-1 max-w-[165px]" title={record.ioc_name}>
                          {record.ioc_name}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {record.ioc_name.includes(',') ? 'CCPS Investigators' : 'CCPS Investigator'}
                        </span>
                        {(record.created_by_email || isOwn) && (
                          <span className="block text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate max-w-[155px]" title={record.created_by_email || ''}>
                            {isOwn ? 'Uploaded by: You' : `By: ${record.created_by_email?.split('@')[0]}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Status Badge */}
                  <td className="py-3.5 px-2.5 whitespace-nowrap">
                    {getStatusBadge(record.status)}
                  </td>

                  {/* Actions Column (Single expandable menu button) */}
                  <td className="py-3.5 px-2 text-center whitespace-nowrap sticky right-0 xl:static bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-10 shadow-[-10px_0_15px_-4px_rgba(15,23,42,0.06)] xl:shadow-none border-l xl:border-l-0 border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        data-action-menu-trigger
                        disabled={!canModify}
                        onClick={(e) => canModify && handleToggleActionMenu(e, record)}
                        aria-expanded={openMenu?.record.id === record.id}
                        aria-haspopup="menu"
                        title={
                          canModify
                            ? 'Open case actions'
                            : 'Only the uploader or an Admin can access actions for this case'
                        }
                        aria-label={`Actions for ${record.case_id}`}
                        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-all shadow-xs ${!canModify
                            ? 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-800 opacity-45 cursor-not-allowed'
                            : openMenu?.record.id === record.id
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md scale-105 cursor-pointer'
                              : 'bg-slate-50 text-slate-700 border-slate-200/90 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-blue-950/60 dark:hover:text-blue-400 dark:hover:border-blue-700 cursor-pointer active:scale-95'
                          }`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
                        {(record.pdf_attachments?.length || 0) > 1 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-mono font-bold flex items-center justify-center shadow-xs">
                            {record.pdf_attachments.length}
                          </span>
                        )}
                      </button>
                    </div>
                  </td>

                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Portal Dropdown Menu (never clipped by table overflow containers) */}
      {openMenu &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: `${openMenu.top}px`,
              left: `${openMenu.left}px`,
              transform: openMenu.openUpward ? 'translateY(-100%)' : 'none',
            }}
            className="z-[90] w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl shadow-slate-900/15 dark:shadow-black/50 p-1.5 animate-fade-in"
          >
            <div className="px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 truncate">
                {openMenu.record.case_id}
              </span>
              {(openMenu.record.pdf_attachments?.length || 0) > 1 && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-300 shrink-0">
                  {openMenu.record.pdf_attachments.length} PDFs
                </span>
              )}
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = openMenu.record;
                setOpenMenu(null);
                onViewPdf(target);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-950/60 dark:hover:text-blue-300 transition-colors cursor-pointer text-left"
            >
              <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>View PDF</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = openMenu.record;
                setOpenMenu(null);
                if (typeof onExportCase === 'function') {
                  onExportCase(target);
                } else {
                  exportSingleCaseDocket(target);
                }
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 transition-colors cursor-pointer text-left"
            >
              <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = openMenu.record;
                setOpenMenu(null);
                onEditCase(target);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/60 dark:hover:text-amber-300 transition-colors cursor-pointer text-left"
            >
              <Edit3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Edit Case</span>
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = openMenu.record;
                setOpenMenu(null);
                onDeleteCase(target);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer text-left"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Delete Case</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
};
