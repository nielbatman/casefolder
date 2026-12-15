import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoomLevel: number;
  onPageVisible?: (pageNumber: number) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoomLevel,
  onPageVisible,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const renderObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
        }
      },
      { rootMargin: '600px 0px' }
    );
    renderObserver.observe(el);

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            onPageVisible?.(pageNumber);
          }
        }
      },
      { threshold: [0.35, 0.65] }
    );
    visibilityObserver.observe(el);

    return () => {
      renderObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, [pageNumber, onPageVisible]);

  useEffect(() => {
    if (!isNearViewport || containerWidth <= 0) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        setIsRendering(true);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(240, containerWidth * (zoomLevel / 100));
        const cssScale = targetCssWidth / baseViewport.width;
        const cssViewport = page.getViewport({ scale: cssScale });

        setPageSize({
          width: Math.floor(cssViewport.width),
          height: Math.floor(cssViewport.height),
        });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const context = canvas.getContext('2d');
        if (!context) return;

        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: renderViewport,
        });

        await renderTask.promise;
      } catch (err: unknown) {
        const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
        if (name !== 'RenderingCancelledException' && !cancelled) {
          console.warn(`PDF page ${pageNumber} render warning:`, err);
        }
      } finally {
        if (!cancelled) {
          setIsRendering(false);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, zoomLevel, isNearViewport]);

  const fallbackHeight = pageSize ? pageSize.height : Math.round(Math.max(240, containerWidth * (zoomLevel / 100)) * 1.414);
  const fallbackWidth = pageSize ? pageSize.width : Math.round(Math.max(240, containerWidth * (zoomLevel / 100)));

  return (
    <div
      ref={wrapperRef}
      style={{ width: `${fallbackWidth}px`, minHeight: `${fallbackHeight}px` }}
      className="relative mx-auto bg-white rounded-lg shadow-md border border-slate-200/90 dark:border-slate-800 overflow-hidden flex items-center justify-center"
    >
      <canvas ref={canvasRef} className="block" />
      {(!isNearViewport || isRendering) && !pageSize && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <span className="text-[11px] font-mono">Page {pageNumber}</span>
        </div>
      )}
    </div>
  );
};

interface PdfCanvasViewerProps {
  url: string;
  fileName?: string;
  zoomLevel: number;
  onOpenExternal?: () => void;
}

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({
  url,
  fileName,
  zoomLevel,
  onOpenExternal,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(320);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingDoc, setIsLoadingDoc] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const available = Math.max(260, el.clientWidth - 20);
      setContainerWidth(available);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let activeDoc: pdfjsLib.PDFDocumentProxy | null = null;

    const loadDocument = async () => {
      setIsLoadingDoc(true);
      setRenderError(null);
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);

      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} while loading PDF`);
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await doc.cleanup();
          return;
        }
        activeDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unable to render PDF preview.';
          setRenderError(msg);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDoc(false);
        }
      }
    };

    loadDocument();

    return () => {
      cancelled = true;
      if (activeDoc) {
        activeDoc.cleanup().catch(() => {});
      }
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [url]);

  return (
    <div className="relative w-full h-full flex flex-col">
      <div
        ref={scrollContainerRef}
        className="flex-1 w-full overflow-auto px-2.5 py-3 space-y-3 bg-slate-200/70 dark:bg-slate-950"
      >
        {isLoadingDoc ? (
          <div className="h-full flex flex-col items-center justify-center gap-2.5 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600 dark:text-blue-400" />
            <p className="text-xs font-semibold">Rendering PDF pages...</p>
          </div>
        ) : renderError ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 max-w-sm mx-auto gap-3">
            <FileText className="w-10 h-10 text-slate-400" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {fileName || 'Case Folder PDF'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {renderError}
              </p>
            </div>
            {onOpenExternal && (
              <button
                type="button"
                onClick={onOpenExternal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open PDF</span>
              </button>
            )}
          </div>
        ) : (
          pdfDoc &&
          Array.from({ length: numPages }, (_, idx) => (
            <PdfPageCanvas
              key={`${url}-page-${idx + 1}`}
              pdfDoc={pdfDoc}
              pageNumber={idx + 1}
              containerWidth={containerWidth}
              zoomLevel={zoomLevel}
              onPageVisible={setCurrentPage}
            />
          ))
        )}
      </div>

      {!isLoadingDoc && !renderError && numPages > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
          <div className="px-3 py-1 rounded-full bg-slate-900/80 dark:bg-slate-800/90 text-white text-[11px] font-mono font-semibold shadow-lg backdrop-blur-md">
            Page {currentPage} of {numPages}
          </div>
        </div>
      )}
    </div>
  );
};
