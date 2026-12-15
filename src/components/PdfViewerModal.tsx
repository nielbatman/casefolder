import React, { useState, useEffect } from 'react';
import type { CaseRecord, PdfAttachment } from '../types/case';
import { formatFileSize } from '../utils/pdfGenerator';
import { CaseService, type TransferProgress } from '../services/caseService';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import {
  X,
  Download,
  Printer,
  ZoomIn,
  ZoomOut,
  FileText,
  ShieldCheck,
  Loader2,
} from 'lucide-react';

interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseRecord: CaseRecord | null;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  isOpen,
  onClose,
  caseRecord,
}) => {
  const [activeAttachmentIndex, setActiveAttachmentIndex] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [resolvedState, setResolvedState] = useState<{ key: string; url: string } | null>(null);
  const [progressState, setProgressState] = useState<{ key: string; progress: TransferProgress } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const attachments = caseRecord?.pdf_attachments || [];
  const safeIndex = activeAttachmentIndex < attachments.length ? activeAttachmentIndex : 0;
  const currentAttachment: PdfAttachment | undefined = attachments[safeIndex] || attachments[0];
  const caseRecordId = caseRecord?.id;
  const attachmentKey = currentAttachment
    ? `${caseRecordId || 'none'}::${currentAttachment.id || safeIndex}::${currentAttachment.drive_file_id || currentAttachment.url || ''}`
    : '';

  useEffect(() => {
    if (!isOpen || !currentAttachment || !attachmentKey) {
      return;
    }

    let active = true;
    let createdBlobUrl: string | null = null;
    const currentKey = attachmentKey;

    CaseService.resolveAttachmentUrl(currentAttachment, caseRecordId, (progress) => {
      if (active) {
        setProgressState({ key: currentKey, progress });
      }
    })
      .then((url) => {
        if (!active) {
          if (url.startsWith('blob:') && url !== currentAttachment.url) {
            URL.revokeObjectURL(url);
          }
          return;
        }
        if (url.startsWith('blob:') && url !== currentAttachment.url) {
          createdBlobUrl = url;
        }
        setErrorState(null);
        setProgressState(null);
        setResolvedState({ key: currentKey, url });
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Unable to load PDF attachment.';
          setErrorState({ key: currentKey, message: msg });
          setProgressState(null);
          setResolvedState(null);
        }
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [isOpen, currentAttachment, caseRecordId, attachmentKey]);

  const handleCloseModal = () => {
    setActiveAttachmentIndex(0);
    setResolvedState(null);
    setProgressState(null);
    setErrorState(null);
    onClose();
  };

  if (!isOpen || !caseRecord) return null;

  const resolvedUrl = resolvedState?.key === attachmentKey ? resolvedState.url : '';
  const loadProgress = progressState?.key === attachmentKey ? progressState.progress : null;
  const loadError = errorState?.key === attachmentKey ? errorState.message : null;
  const activeUrl = resolvedUrl;

  const handleZoomIn = () => setZoomLevel((prev) => Math.min(prev + 20, 200));
  const handleResetZoom = () => setZoomLevel(100);
  const handleZoomOut = () => setZoomLevel((prev) => Math.max(prev - 20, 60));

  const handleDownload = async () => {
    if (!currentAttachment) return;
    const downloadUrl = activeUrl || (await CaseService.resolveAttachmentUrl(currentAttachment, caseRecord.id));
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = currentAttachment.name || `${caseRecord.case_id}_Dossier.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = async () => {
    if (!currentAttachment) return;
    const printUrl = activeUrl || (await CaseService.resolveAttachmentUrl(currentAttachment, caseRecord.id));
    const printWindow = window.open(printUrl, '_blank');
    if (printWindow) {
      printWindow.focus();
      printWindow.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-0 sm:p-4">
      {/* Container */}
      <div 
        className="w-full h-full sm:max-w-6xl sm:h-[92vh] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fade-in"
        role="dialog"
        aria-modal="true"
      >
        {/* Top Control Bar */}
        <div className="px-3.5 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 space-y-1.5 sm:space-y-0">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            {/* File & Case Identity */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] sm:text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-transparent whitespace-nowrap shrink-0">
                    {caseRecord.case_id}
                  </span>
                  <span className="hidden sm:inline text-sm font-semibold text-slate-900 dark:text-white truncate max-w-md">
                    {currentAttachment?.name || 'Case_Folder_Document.pdf'}
                  </span>
                </div>
                <div className="hidden sm:flex text-[11px] text-slate-500 dark:text-slate-400 items-center gap-2 mt-0.5 truncate">
                  {currentAttachment?.document_type && (
                    <>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {currentAttachment.document_type}
                      </span>
                      <span>•</span>
                    </>
                  )}
                  <span>{currentAttachment ? formatFileSize(currentAttachment.size) : '0 KB'}</span>
                  <span>•</span>
                  <span className="truncate">IOC: {caseRecord.ioc_name}</span>
                </div>
              </div>
            </div>

            {/* Viewer Tools & Actions */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Zoom Controls (Desktop + Mobile) */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700/80 p-0.5">
                <button
                  onClick={handleZoomOut}
                  disabled={zoomLevel <= 60}
                  className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  onClick={handleResetZoom}
                  className="px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-mono font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
                  title="Reset Zoom to 100%"
                >
                  {zoomLevel}%
                </button>
                <button
                  onClick={handleZoomIn}
                  disabled={zoomLevel >= 200}
                  className="p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white disabled:opacity-30 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  title="Zoom In"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>

              {/* Print Action (Desktop) */}
              <button
                onClick={handlePrint}
                className="hidden sm:flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 items-center justify-center transition-colors cursor-pointer"
                title="Print Document"
                aria-label="Print Document"
              >
                <Printer className="w-4 h-4" />
              </button>

              {/* Download Action */}
              <button
                onClick={handleDownload}
                className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 flex items-center justify-center transition-colors cursor-pointer"
                title="Download PDF File"
                aria-label="Download PDF File"
              >
                <Download className="w-4 h-4" />
              </button>

              {/* Close Modal */}
              <button
                onClick={handleCloseModal}
                className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-400 dark:hover:text-white dark:border-transparent flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close PDF Viewer"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Mobile Metadata Row (never gets squished next to buttons) */}
          <div className="sm:hidden text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap leading-snug">
            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-full">
              {currentAttachment?.name || 'Case_Folder_Document.pdf'}
            </span>
            {currentAttachment?.document_type && (
              <>
                <span>•</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  {currentAttachment.document_type}
                </span>
              </>
            )}
            <span>•</span>
            <span>{currentAttachment ? formatFileSize(currentAttachment.size) : '0 KB'}</span>
            <span>•</span>
            <span className="truncate">IOC: {caseRecord.ioc_name}</span>
          </div>
        </div>

        {/* Multi-Attachment Tabs (if multiple attachments exist) */}
        {attachments.length > 1 && (
          <div className="flex items-center gap-1 px-4 sm:px-6 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400 mr-2 flex-shrink-0">
              Folder Exhibits:
            </span>
            {attachments.map((att, idx) => (
              <button
                key={att.id || idx}
                onClick={() => {
                  setActiveAttachmentIndex(idx);
                  setResolvedState(null);
                  setProgressState(null);
                  setErrorState(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'bg-blue-600 text-white shadow-sm font-semibold'
                    : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200 dark:border-transparent'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="truncate max-w-[140px]">{att.name}</span>
                {att.document_type && att.document_type !== 'General Case Folder' && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                      idx === safeIndex
                        ? 'bg-white/20 text-white'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    }`}
                  >
                    {att.document_type}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Document Body / Viewer Frame */}
        <div className="flex-1 bg-slate-100/80 dark:bg-slate-950 relative overflow-hidden flex items-center justify-center p-2 sm:p-4">
          {currentAttachment ? (
            loadError ? (
              <div className="text-center p-8 max-w-md">
                <FileText className="w-12 h-12 text-rose-400 mx-auto mb-3" />
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{loadError}</p>
              </div>
            ) : activeUrl ? (
              isMobileViewport ? (
                <div className="w-full h-full bg-white dark:bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800/80 flex flex-col">
                  <PdfCanvasViewer
                    key={activeUrl}
                    url={activeUrl}
                    fileName={currentAttachment.name}
                    zoomLevel={zoomLevel}
                    onOpenExternal={handleDownload}
                  />
                </div>
              ) : (
                <div
                  style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
                  className="w-full h-full max-w-4xl bg-white dark:bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800/80 transition-transform duration-150 flex flex-col"
                >
                  <iframe
                    key={activeUrl}
                    src={`${activeUrl}#toolbar=0`}
                    title={currentAttachment.name || 'PDF Preview'}
                    className="w-full h-full border-0 bg-slate-100 dark:bg-slate-800"
                  />
                </div>
              )
            ) : (
              <div className="w-full max-w-sm p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto border border-blue-500/20">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {loadProgress?.stage === 'transferring'
                      ? 'Loading PDF...'
                      : 'Loading...'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {currentAttachment.name}
                  </p>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${loadProgress?.percent ?? 15}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 transition-all duration-150"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>
                    {loadProgress
                      ? `${formatFileSize(loadProgress.loadedBytes)} / ${formatFileSize(loadProgress.totalBytes)}`
                      : formatFileSize(currentAttachment.size)}
                  </span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">
                    {loadProgress?.percent ?? 15}%
                  </span>
                </div>
              </div>
            )
          ) : (
            <div className="text-center p-8">
              <FileText className="w-12 h-12 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No PDF attachment available for this case record.</p>
            </div>
          )}
        </div>

        {/* Bottom Chain-of-Custody Attestation Footer */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span className="font-medium text-slate-700 dark:text-slate-300">CALOOCAN CITY POLICE STATION (CCPS-SIDMB) • Verified Chain-of-Custody</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-slate-700 dark:text-slate-300">
            <span>Docket: {caseRecord.case_id}</span>
            {caseRecord.barangay && (
              <>
                <span>•</span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">{caseRecord.barangay}</span>
              </>
            )}
            <span>•</span>
            <span>Date: {caseRecord.date_committed}</span>
          </div>
        </div>

      </div>
    </div>
  );
};
