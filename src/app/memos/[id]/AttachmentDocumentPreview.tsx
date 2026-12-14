'use client';

import { useTranslation } from '@/i18n/client';
import { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, RotateCcw, RotateCw, Scan, ZoomIn, ZoomOut } from 'lucide-react';

type Attachment = {
  id: string;
  fileName: string;
  mimeType: string;
};

type PdfViewport = { width: number; height: number };
type PdfPage = {
  rotate: number;
  getViewport: (options: { scale: number; rotation?: number }) => PdfViewport;
  render: (options: {
    canvas: HTMLCanvasElement;
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewport;
  }) => { promise: Promise<void> };
};
type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

export function PdfPages({ url, fileName }: { url: string; fileName: string }) {
  const tr = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ rotation: 0, zoom: 100 });
  const scheduleRenderRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    viewRef.current = { rotation, zoom };
    scheduleRenderRef.current?.();
  }, [rotation, zoom]);

  useEffect(() => {
    let cancelled = false;
    let document: PdfDocument | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let resizeFrame = 0;
    let renderVersion = 0;
    let lastRenderKey = '';

    async function renderPages() {
      const container = containerRef.current;
      if (!container || !document || cancelled) return;
      const availableWidth = Math.floor(container.clientWidth);
      const { rotation, zoom } = viewRef.current;
      const renderKey = `${availableWidth}:${rotation}:${zoom}`;
      if (availableWidth < 1 || renderKey === lastRenderKey) return;
      lastRenderKey = renderKey;
      const currentVersion = ++renderVersion;
      const fragment = window.document.createDocumentFragment();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        if (cancelled || currentVersion !== renderVersion) return;
        const pageRotation = (page.rotate + rotation + 360) % 360;
        const originalViewport = page.getViewport({ scale: 1, rotation: pageRotation });
        const cssWidth = Math.max(1, Math.floor(availableWidth * zoom / 100));
        const cssScale = cssWidth / originalViewport.width;
        const renderScale = Math.min(cssScale * pixelRatio, 4096 / Math.max(originalViewport.width, originalViewport.height));
        const renderViewport = page.getViewport({ scale: renderScale, rotation: pageRotation });
        const canvas = window.document.createElement('canvas');
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Canvas is unavailable');
        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${Math.ceil(originalViewport.height * cssScale)}px`;
        canvas.className = 'block max-w-none bg-white shadow-sm';
        canvas.setAttribute('aria-label', tr("{0} หน้า {1}", fileName, pageNumber));
        await page.render({ canvas, canvasContext: context, viewport: renderViewport }).promise;
        if (cancelled || currentVersion !== renderVersion) return;
        fragment.appendChild(canvas);
      }

      if (!cancelled && currentVersion === renderVersion) {
        container.replaceChildren(fragment);
        setStatus('ready');
      }
    }

    function scheduleRender() {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => {
        void renderPages().catch(() => {
          if (!cancelled) {
            lastRenderKey = '';
            setStatus('error');
          }
        });
      });
    }
    scheduleRenderRef.current = scheduleRender;

    async function loadDocument() {
      try {
        const [response, pdfjs] = await Promise.all([
          fetch(url, { credentials: 'same-origin' }),
          import('pdfjs-dist/build/pdf.mjs'),
        ]);
        if (!response.ok) throw new Error('Cannot load PDF');
        pdfjs.GlobalWorkerOptions.workerSrc = '/api/pdf-worker';
        const bytes = new Uint8Array(await response.arrayBuffer());
        document = await pdfjs.getDocument({ data: bytes }).promise as PdfDocument;
        if (cancelled) {
          void document.destroy();
          return;
        }
        await renderPages();
        if (cancelled) return;
        resizeObserver = new ResizeObserver(scheduleRender);
        if (containerRef.current) resizeObserver.observe(containerRef.current);
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    void loadDocument();
    return () => {
      cancelled = true;
      scheduleRenderRef.current = null;
      renderVersion += 1;
      window.cancelAnimationFrame(resizeFrame);
      resizeObserver?.disconnect();
      void document?.destroy();
    };
  }, [fileName, url, tr]);

  return (
    <div data-document-view className="relative w-full min-w-0">
      {status === 'ready' && (
        <DocumentViewToolbar zoom={zoom} setZoom={setZoom} setRotation={setRotation} />
      )}
      {status === 'loading' && <div className="grid min-h-48 place-items-center bg-white text-sm text-slate-500">{tr("กำลังแสดง PDF…")}</div>}
      {status === 'error' && <div className="grid min-h-48 place-items-center bg-white p-6 text-center text-sm text-rose-600">{tr("ไม่สามารถแสดง PDF นี้ได้")}</div>}
      <div ref={containerRef} className={`w-full space-y-4 overflow-x-auto ${status !== 'ready' ? 'absolute inset-x-0 top-0 invisible' : ''}`} />
    </div>
  );
}

export function DocumentViewToolbar({ zoom, setZoom, setRotation }: {
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  setRotation: React.Dispatch<React.SetStateAction<number>>;
}) {
  const tr = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onFullscreenChange = () => {
      setExpanded(document.fullscreenElement === toolbarRef.current?.closest('[data-document-view]'));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  async function toggleFullscreen() {
    const viewer = toolbarRef.current?.closest<HTMLElement>('[data-document-view]');
    if (!viewer) return;
    try {
      if (document.fullscreenElement === viewer) await document.exitFullscreen();
      else if (viewer.requestFullscreen) await viewer.requestFullscreen();
      else setZoom((value) => value < 200 ? 200 : 100);
    } catch {
      setZoom((value) => value < 200 ? 200 : 100);
    }
  }

  return (
    <div ref={toolbarRef} data-document-toolbar role="group" aria-label={tr("เครื่องมือดูเอกสาร")} className="z-10 mb-3 flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 shadow-sm print:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
    <PdfTool label={tr("หมุนซ้าย 90°")} icon={RotateCcw} onClick={() => setRotation((value) => (value + 270) % 360)} />
    <PdfTool label={tr("หมุนขวา 90°")} icon={RotateCw} onClick={() => setRotation((value) => (value + 90) % 360)} />
    <PdfTool label={tr("ซูมออก")} icon={ZoomOut} disabled={zoom <= 50} onClick={() => setZoom((value) => value - 25)} />
    <output className="min-w-12 text-center text-xs tabular-nums" aria-label={tr("ระดับซูม")}>{zoom}%</output>
    <PdfTool label={tr("ซูมเข้า")} icon={ZoomIn} disabled={zoom >= 200} onClick={() => setZoom((value) => value + 25)} />
    <PdfTool label={tr("พอดีหน้าจอ")} icon={Scan} disabled={zoom === 100} onClick={() => setZoom(100)} />
    <PdfTool label={expanded ? tr("ออกจากเต็มจอ") : tr("ขยายเต็มจอ")} icon={expanded ? Minimize : Maximize} onClick={() => void toggleFullscreen()} />
    </div>
  );
}

function PdfTool({ label, icon: Icon, onClick, disabled }: {
  label: string;
  icon: typeof ZoomIn;
  onClick: () => void;
  disabled?: boolean;
}) {
  const tr = useTranslation();
  return (
    <button type="button" title={tr(label)} aria-label={tr(label)} onClick={onClick} disabled={disabled}
      className="rounded-md p-2 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-40 dark:hover:bg-slate-800">
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

function RotatableAttachment({ children }: { children: React.ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;
    const measure = () => setSize({ width: viewport.clientWidth, height: content.offsetHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const sideways = rotation % 180 !== 0;
  const width = sideways ? size.height : size.width;
  const height = sideways ? size.width : size.height;
  const scale = (width > 0 ? Math.min(1, size.width / width) : 1) * zoom / 100;
  const transformed = Boolean(size.width && size.height && (rotation !== 0 || zoom !== 100));

  return (
    <div data-document-view>
      <div className="print:hidden">
        <DocumentViewToolbar zoom={zoom} setZoom={setZoom} setRotation={setRotation} />
      </div>
      <div ref={viewportRef} className="w-full overflow-x-auto print:overflow-visible">
        <div className="relative mx-auto print:!h-auto print:!w-full"
          style={transformed ? { width: Math.ceil(width * scale), height: Math.ceil(height * scale) } : undefined}>
          <div ref={contentRef} className="print:!static print:!w-full print:!transform-none"
            style={transformed ? {
              position: 'absolute', top: '50%', left: '50%', width: size.width,
              transform: `translate(-50%, -50%) rotate(${rotation}deg) scale(${scale})`,
            } : undefined}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function OfficeDocument({ url, fileName }: { url: string; fileName: string }) {
  const tr = useTranslation();
  const [html, setHtml] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { credentials: 'same-origin', signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as { html?: string };
        if (!response.ok || !body.html) throw new Error('Cannot preview office document');
        setHtml(body.html);
      })
      .catch((requestError: unknown) => {
        if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) setError(true);
      });
    return () => controller.abort();
  }, [url]);

  if (error) return <div className="grid min-h-48 place-items-center bg-white p-6 text-center text-sm text-rose-600">{tr("ไม่สามารถแสดงไฟล์ {0} ได้", fileName)}</div>;
  if (!html) return <div className="grid min-h-48 place-items-center bg-white text-sm text-slate-500">{tr("กำลังแสดงเอกสาร…")}</div>;

  return <div className="attachment-office-preview" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function AttachmentDocumentPreview({ memoId, attachments }: { memoId: string; attachments: Attachment[] }) {
  const tr = useTranslation();
  return (
    <section className="mb-6 space-y-6">
      {attachments.map((attachment) => {
        const baseUrl = `/api/memos/${memoId}/attachments/${attachment.id}`;
        const extension = attachment.fileName.split('.').pop()?.toLowerCase() ?? '';
        const isPdf = attachment.mimeType === 'application/pdf' || extension === 'pdf';
        const isImage = attachment.mimeType.startsWith('image/');
        const isOffice = ['doc', 'docx', 'xls', 'xlsx'].includes(extension);

        return (
          <div key={attachment.id} className="w-full min-w-0 bg-white dark:bg-slate-950">
            {isPdf && <PdfPages url={`${baseUrl}?view=1`} fileName={attachment.fileName} />}
            {isImage && (
              <RotatableAttachment>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${baseUrl}?view=1`} alt={attachment.fileName} loading="lazy" className="block h-auto w-full bg-white object-contain" />
              </RotatableAttachment>
            )}
            {isOffice && (
              <RotatableAttachment>
                <OfficeDocument url={`${baseUrl}?preview=html`} fileName={attachment.fileName} />
              </RotatableAttachment>
            )}
            {!isPdf && !isImage && !isOffice && (
              <div className="grid min-h-48 place-items-center bg-white p-6 text-center text-sm text-slate-600">{tr("ไฟล์ประเภทนี้ยังไม่รองรับการแสดงตัวอย่าง")}</div>
            )}
          </div>
        );
      })}
      <style jsx global>{`
        .attachment-office-preview {
          width: 100%;
          color: #0f172a;
          overflow: visible;
          overflow-wrap: anywhere;
        }
        .attachment-office-preview .word-document,
        .attachment-office-preview .word-page,
        .attachment-office-preview .excel-sheet {
          width: 100%;
          min-width: 0;
          background: #fff;
          overflow: visible;
        }
        .attachment-office-preview .word-document,
        .attachment-office-preview .word-page {
          aspect-ratio: 210 / 297;
          padding: clamp(1rem, 5vw, 20mm);
        }
        .attachment-office-preview .legacy-word-document {
          min-height: 0;
          padding: 0;
          aspect-ratio: auto;
          background: transparent;
        }
        .attachment-office-preview .legacy-word-document .word-page {
          width: 100%;
          background: #fff;
        }
        .attachment-office-preview .word-page + .word-page {
          margin-top: 1rem;
        }
        .attachment-office-preview .excel-sheet {
          padding: clamp(0.75rem, 3vw, 1.5rem);
          margin-bottom: 1rem;
        }
        .attachment-office-preview h2 {
          margin: 0 0 1rem;
          font-size: 1rem;
          font-weight: 700;
        }
        .attachment-office-preview img {
          max-width: 100%;
          height: auto;
        }
        .attachment-office-preview table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-size: clamp(0.625rem, 2vw, 0.875rem);
        }
        .attachment-office-preview td,
        .attachment-office-preview th {
          border: 1px solid #cbd5e1;
          padding: 0.35rem;
          vertical-align: top;
          white-space: normal;
          overflow-wrap: anywhere;
        }
      `}</style>
    </section>
  );
}
