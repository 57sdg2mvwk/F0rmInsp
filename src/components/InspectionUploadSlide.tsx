import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Eye,
  EyeOff,
  FileText,
  FolderArchive,
  Play,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  InspectedFile,
  LinkedInspectionImage,
  ProcessMetrics,
  ProcessStage,
  ProcessingMode,
} from '../types/digitization';
import {
  MAX_FILE_SIZE_BYTES,
  analyzeAndExtractPdf,
  analyzeAndExtractZip,
  formatBytes,
  readFileBytesWithProgress,
  validatePdfHeader,
  validateZipHeader,
} from '../utils/fileInspector';
import { CreationStepper } from './CreationStepper';
import { ModeSelector3D } from './ModeSelector3D';
import { ProcessActivityPanel } from './ProcessActivityPanel';
import { SpatialDocumentStage3D } from './SpatialDocumentStage3D';

const INITIAL_METRICS: ProcessMetrics = {
  progress: 0,
  bytesTransferred: 0,
  totalBytes: 0,
  transferRateMBps: 0,
  elapsedSeconds: 0,
  extractedCount: 0,
  totalImagesExpected: 0,
};

export function InspectionUploadSlide() {
  const [mode, setMode] = useState<ProcessingMode>(ProcessingMode.PDF_DIRECT);
  const [stage, setStage] = useState<ProcessStage>(ProcessStage.IDLE);
  const [isDragging, setIsDragging] = useState(false);
  const [showActivity, setShowActivity] = useState(true);

  const [pdfFile, setPdfFile] = useState<InspectedFile | null>(null);
  const [zipFile, setZipFile] = useState<InspectedFile | null>(null);
  const [metrics, setMetrics] = useState<ProcessMetrics>(INITIAL_METRICS);
  const [linkedImages, setLinkedImages] = useState<LinkedInspectionImage[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const unifiedInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const revokeGeneratedUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  const abortRunningProcess = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRunningProcess();
      revokeGeneratedUrls();
    };
  }, [abortRunningProcess, revokeGeneratedUrls]);

  const startRealProcessing = useCallback(
    async (
      activeMode: ProcessingMode,
      activePdf: InspectedFile,
      activeZip: InspectedFile | null
    ) => {
      abortRunningProcess();
      revokeGeneratedUrls();

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const { signal } = controller;

      setErrorMessage(null);
      setShowActivity(true);
      setLinkedImages([]);

      const totalBytes = activePdf.size + (activeZip?.size ?? 0);
      const startedAt = performance.now();

      setStage(ProcessStage.UPLOADING);
      setMetrics({
        progress: 0,
        bytesTransferred: 0,
        totalBytes,
        transferRateMBps: 0,
        elapsedSeconds: 0,
        extractedCount: 0,
        totalImagesExpected: 0,
      });

      try {
        // Step 1: Read real bytes from PDF (and ZIP if present) with real progress
        let cumulativeRead = 0;
        const pdfBytes = await readFileBytesWithProgress(
          activePdf.file,
          (read, _fileTotal, rateMBps) => {
            const transferred = read;
            const pct = totalBytes > 0 ? Math.min(55, (transferred / totalBytes) * 55) : 55;
            setMetrics((prev) => ({
              ...prev,
              progress: pct,
              bytesTransferred: transferred,
              transferRateMBps: rateMBps,
              elapsedSeconds: (performance.now() - startedAt) / 1000,
            }));
          },
          signal
        );
        cumulativeRead += activePdf.size;

        let zipBytes: Uint8Array | null = null;
        if (activeMode === ProcessingMode.ZIP_PLUS_PDF && activeZip) {
          zipBytes = await readFileBytesWithProgress(
            activeZip.file,
            (read, _fileTotal, rateMBps) => {
              const transferred = cumulativeRead + read;
              const pct = totalBytes > 0 ? Math.min(60, (transferred / totalBytes) * 60) : 60;
              setMetrics((prev) => ({
                ...prev,
                progress: pct,
                bytesTransferred: transferred,
                transferRateMBps: rateMBps,
                elapsedSeconds: (performance.now() - startedAt) / 1000,
              }));
            },
            signal
          );
        }

        // Ensure upload step visually settles cleanly if file was small/cached
        const readElapsed = performance.now() - startedAt;
        if (readElapsed < 280) {
          await new Promise<void>((resolve, reject) => {
            const t = window.setTimeout(resolve, 280 - readElapsed);
            signal.addEventListener('abort', () => {
              window.clearTimeout(t);
              reject(new DOMException('Cancelado', 'AbortError'));
            }, { once: true });
          });
        }

        // Step 2: Real binary extraction of PDF structure & images / ZIP decompression
        const extractStartedAt = performance.now();
        setStage(ProcessStage.EXTRACTING);
        setMetrics((prev) => ({
          ...prev,
          progress: 65,
          bytesTransferred: totalBytes,
          transferRateMBps: 0,
          elapsedSeconds: (performance.now() - startedAt) / 1000,
        }));

        const pdfAnalysis = await analyzeAndExtractPdf(
          pdfBytes,
          (count) => {
            setMetrics((prev) => ({
              ...prev,
              progress: Math.min(82, 65 + count * 2),
              extractedCount: count,
              elapsedSeconds: (performance.now() - startedAt) / 1000,
            }));
          },
          signal
        );

        const updatedPdf: InspectedFile = {
          ...activePdf,
          pageCount: pdfAnalysis.pageCount,
          imageObjectCount: pdfAnalysis.imageObjectCount,
        };
        setPdfFile(updatedPdf);

        let zipImages: LinkedInspectionImage[] = [];
        if (zipBytes && activeZip) {
          const zipAnalysis = await analyzeAndExtractZip(
            zipBytes,
            (count) => {
              setMetrics((prev) => ({
                ...prev,
                progress: Math.min(92, 75 + count * 2),
                extractedCount: pdfAnalysis.images.length + count,
                elapsedSeconds: (performance.now() - startedAt) / 1000,
              }));
            },
            signal
          );

          zipImages = zipAnalysis.images;
          setZipFile({
            ...activeZip,
            zipEntryCount: zipAnalysis.entryCount,
          });
        }

        const extractElapsed = performance.now() - extractStartedAt;
        if (extractElapsed < 300) {
          await new Promise<void>((resolve, reject) => {
            const t = window.setTimeout(resolve, 300 - extractElapsed);
            signal.addEventListener('abort', () => {
              window.clearTimeout(t);
              reject(new DOMException('Cancelado', 'AbortError'));
            }, { once: true });
          });
        }

        // Step 3: Finalize package preparation
        const linkStartedAt = performance.now();
        setStage(ProcessStage.LINKING);
        setMetrics((prev) => ({
          ...prev,
          progress: 94,
          elapsedSeconds: (performance.now() - startedAt) / 1000,
        }));

        // Prefer real original ZIP images when in ZIP+PDF mode and ZIP had images, otherwise PDF images
        let finalImages: LinkedInspectionImage[] = [];
        if (zipImages.length > 0) {
          for (const pdfImg of pdfAnalysis.images) {
            URL.revokeObjectURL(pdfImg.src);
          }
          finalImages = zipImages.map((img, i) => ({
            ...img,
            pageNumber:
              pdfAnalysis.pageCount > 0
                ? Math.min(pdfAnalysis.pageCount, i + 1)
                : null,
          }));
        } else {
          finalImages = pdfAnalysis.images;
        }

        objectUrlsRef.current = finalImages.map((img) => img.src);

        const linkElapsed = performance.now() - linkStartedAt;
        if (linkElapsed < 240) {
          await new Promise<void>((resolve, reject) => {
            const t = window.setTimeout(resolve, 240 - linkElapsed);
            signal.addEventListener('abort', () => {
              window.clearTimeout(t);
              reject(new DOMException('Cancelado', 'AbortError'));
            }, { once: true });
          });
        }

        const finalElapsed = (performance.now() - startedAt) / 1000;
        setLinkedImages(finalImages);
        setStage(ProcessStage.COMPLETED);
        setMetrics({
          progress: 100,
          bytesTransferred: totalBytes,
          totalBytes,
          transferRateMBps: 0,
          elapsedSeconds: finalElapsed,
          extractedCount: finalImages.length,
          totalImagesExpected: finalImages.length,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo procesar el archivo seleccionado.'
        );
        setStage(ProcessStage.ERROR);
      }
    },
    [abortRunningProcess, revokeGeneratedUrls]
  );

  const handleReset = useCallback(() => {
    abortRunningProcess();
    revokeGeneratedUrls();
    setStage(ProcessStage.IDLE);
    setPdfFile(null);
    setZipFile(null);
    setLinkedImages([]);
    setMetrics(INITIAL_METRICS);
    setErrorMessage(null);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
    if (zipInputRef.current) zipInputRef.current.value = '';
    if (unifiedInputRef.current) unifiedInputRef.current.value = '';
  }, [abortRunningProcess, revokeGeneratedUrls]);

  const handleModeChange = (nextMode: ProcessingMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (stage === ProcessStage.COMPLETED || stage === ProcessStage.ERROR) {
      handleReset();
    } else if (nextMode === ProcessingMode.PDF_DIRECT) {
      setZipFile(null);
      if (pdfFile) {
        void startRealProcessing(ProcessingMode.PDF_DIRECT, pdfFile, null);
      }
    }
  };

  const handleIncomingFiles = useCallback(
    async (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;

      const files = Array.from(fileList);
      const isFreshBatch =
        stage === ProcessStage.COMPLETED || stage === ProcessStage.ERROR;
      let nextPdf = isFreshBatch ? null : pdfFile;
      let nextZip = isFreshBatch ? null : zipFile;
      let error: string | null = null;

      for (const file of files) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          error = `El archivo "${file.name}" supera el límite de 1 GB.`;
          break;
        }

        const lower = file.name.toLowerCase();
        if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
          const inspected = await validatePdfHeader(file);
          if (!inspected.validSignature) {
            error = `"${file.name}" no tiene una cabecera %PDF válida.`;
            break;
          }
          nextPdf = inspected;
        } else if (
          lower.endsWith('.zip') ||
          file.type === 'application/zip' ||
          file.type === 'application/x-zip-compressed'
        ) {
          const inspected = await validateZipHeader(file);
          if (!inspected.validSignature) {
            error = `"${file.name}" no tiene una cabecera ZIP (PK) válida.`;
            break;
          }
          nextZip = inspected;
        } else {
          error = `Formato no compatible: "${file.name}". Usa archivos .pdf o .zip.`;
          break;
        }
      }

      if (error) {
        setErrorMessage(error);
        setStage(ProcessStage.ERROR);
        return;
      }

      let effectiveMode = mode;
      if (nextZip && mode === ProcessingMode.PDF_DIRECT) {
        effectiveMode = ProcessingMode.ZIP_PLUS_PDF;
        setMode(ProcessingMode.ZIP_PLUS_PDF);
      }

      setPdfFile(nextPdf);
      setZipFile(nextZip);
      setErrorMessage(null);

      if (effectiveMode === ProcessingMode.PDF_DIRECT && nextPdf) {
        void startRealProcessing(ProcessingMode.PDF_DIRECT, nextPdf, null);
      } else if (effectiveMode === ProcessingMode.ZIP_PLUS_PDF) {
        if (nextPdf && nextZip) {
          void startRealProcessing(ProcessingMode.ZIP_PLUS_PDF, nextPdf, nextZip);
        } else {
          setStage(ProcessStage.STAGED);
        }
      }
    },
    [mode, pdfFile, stage, startRealProcessing, zipFile]
  );

  const isRunning =
    stage === ProcessStage.UPLOADING ||
    stage === ProcessStage.EXTRACTING ||
    stage === ProcessStage.LINKING;
  const isCompleted = stage === ProcessStage.COMPLETED;

  useEffect(() => {
    const onWindowDragOver = (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = isRunning ? 'none' : 'copy';
      }
    };
    const onWindowDrop = (event: DragEvent) => {
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
    };

    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [isRunning]);

  const handleDragEnter = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isRunning) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = isRunning ? 'none' : 'copy';
    }
    if (!isRunning && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isRunning) return;

    const dt = event.dataTransfer;
    if (dt?.files && dt.files.length > 0) {
      void handleIncomingFiles(dt.files);
      return;
    }
    if (dt?.items && dt.items.length > 0) {
      const extracted: File[] = [];
      for (const item of Array.from(dt.items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) extracted.push(f);
        }
      }
      if (extracted.length > 0) {
        void handleIncomingFiles(extracted);
      }
    }
  };

  const getDropzoneHeading = () => {
    if (stage === ProcessStage.UPLOADING) return 'Leyendo archivo';
    if (stage === ProcessStage.EXTRACTING) return 'Analizando y extrayendo imágenes';
    if (stage === ProcessStage.LINKING) return 'Vinculando imágenes detectadas';
    if (stage === ProcessStage.COMPLETED) return 'Documento procesado';
    if (isDragging) return 'Suelta aquí para cargar';
    return mode === ProcessingMode.ZIP_PLUS_PDF
      ? 'PDF + ZIP a procesar'
      : 'PDF a procesar';
  };

  const getDropzoneSubtext = () => {
    if (stage === ProcessStage.UPLOADING)
      return 'Leyendo contenido binario real del documento.';
    if (stage === ProcessStage.EXTRACTING)
      return mode === ProcessingMode.ZIP_PLUS_PDF
        ? 'Descomprimiendo fotografías reales del paquete ZIP.'
        : 'Buscando páginas e imágenes reales en el PDF.';
    if (stage === ProcessStage.LINKING)
      return 'Asociando imágenes extraídas con su resolución real.';
    if (stage === ProcessStage.COMPLETED && pdfFile) {
      return `${pdfFile.name}${zipFile ? ` + ${zipFile.name}` : ''}`;
    }
    return mode === ProcessingMode.ZIP_PLUS_PDF
      ? 'Arrastra el PDF y el ZIP juntos o selecciónalos por separado'
      : 'Arrastra y suelta un PDF o selecciona un archivo';
  };

  return (
    <motion.aside
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="Panel de nueva digitalización"
      className="w-full max-w-[372px] rounded-2xl border border-slate-200 bg-white"
    >
      {/* Top Animated Slide Header */}
      <header className="relative border-b border-slate-100 px-3.5 pt-3 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {/* Animated Header Inspection Emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.88, rotateY: -18 }}
              animate={{ opacity: 1, scale: 1, rotateY: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
              aria-hidden="true"
            >
              <FileText className="h-3.5 w-3.5" />
              <motion.span
                animate={{
                  y: isRunning ? [-10, 14, -10] : [-10, 14, -10],
                  opacity: isRunning ? [0.25, 0.9, 0.25] : [0, 0.45, 0],
                }}
                transition={{
                  duration: isRunning ? 1.2 : 3.4,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="pointer-events-none absolute inset-x-1 top-1/2 h-[1.5px] bg-slate-900/70"
              />
            </motion.div>

            <div className="min-w-0">
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="text-[9px] font-semibold tracking-[0.07em] uppercase text-slate-400 truncate"
              >
                Digitalización de inspecciones
              </motion.p>
              <motion.h1
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="font-display text-[15px] leading-tight font-extrabold tracking-tight text-slate-900 truncate"
              >
                Nueva digitalización
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="text-[10.5px] text-slate-500 truncate"
              >
                Carga PDF o PDF + ZIP para extraer.
              </motion.p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {(pdfFile || zipFile || isCompleted) && (
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reiniciar carga"
                title="Reiniciar carga"
                className="flex h-6.5 w-6.5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowActivity((prev) => !prev)}
              aria-label={showActivity ? 'Ocultar actividad del proceso' : 'Mostrar actividad del proceso'}
              title={showActivity ? 'Ocultar actividad' : 'Mostrar actividad'}
              className="flex h-6.5 w-6.5 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
            >
              {showActivity ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {/* Subtle Animated Progress Hairline at bottom of header */}
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0 }}
          animate={{
            scaleX: isCompleted
              ? 1
              : isRunning
              ? Math.max(0.08, metrics.progress / 100)
              : 0,
          }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[1.5px] origin-left bg-slate-900"
        />
      </header>

      {/* Main Body */}
      <div className="space-y-2 p-3.5">
        <ModeSelector3D
          mode={mode}
          onChangeMode={handleModeChange}
          disabled={isRunning}
        />

        <CreationStepper mode={mode} stage={stage} />

        {/* Document Dropzone Section */}
        <section
          aria-labelledby="dropzone-section-heading"
          className="rounded-xl border border-slate-200 bg-white p-2.5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                {mode === ProcessingMode.ZIP_PLUS_PDF ? (
                  <FolderArchive className="h-3.5 w-3.5" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="dropzone-section-heading"
                  className="font-display text-[11px] font-bold tracking-tight text-slate-900 truncate"
                >
                  {mode === ProcessingMode.ZIP_PLUS_PDF
                    ? 'DOCUMENTO PDF + ZIP'
                    : 'DOCUMENTO PDF'}
                </h2>
                <p className="text-[10px] text-slate-500 truncate">
                  {mode === ProcessingMode.ZIP_PLUS_PDF
                    ? 'Vincula PDF con fotos originales.'
                    : 'Arrastra o selecciona un PDF.'}
                </p>
              </div>
            </div>

            <span className="font-mono-tabular shrink-0 text-[9.5px] font-semibold text-slate-400 whitespace-nowrap">
              MÁX. 1 GB
            </span>
          </div>

          {/* Interactive 3D Dropzone */}
          <div
            role={!isRunning && !isCompleted ? 'button' : undefined}
            tabIndex={!isRunning && !isCompleted ? 0 : undefined}
            aria-label={
              !isRunning && !isCompleted
                ? 'Zona para arrastrar o hacer clic y seleccionar archivos PDF o ZIP'
                : undefined
            }
            onClick={(event) => {
              if (isRunning || isCompleted) return;
              const target = event.target as HTMLElement;
              if (target.closest('button') || target.closest('input')) return;
              unifiedInputRef.current?.click();
            }}
            onKeyDown={(event) => {
              if (isRunning || isCompleted) return;
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                unifiedInputRef.current?.click();
              }
            }}
            className={`relative overflow-hidden rounded-xl border-[1.5px] border-dashed px-3 py-3.5 text-center transition-colors duration-200 ${
              isDragging
                ? 'border-slate-900 bg-slate-100/70'
                : isCompleted
                ? 'border-slate-300 bg-slate-50/40'
                : 'border-slate-200 bg-slate-50/35 hover:border-slate-300 cursor-pointer'
            }`}
          >
            <div className={isDragging ? 'pointer-events-none' : undefined}>
              <SpatialDocumentStage3D
                mode={mode}
                stage={stage}
                isDragging={isDragging}
                pdfFile={pdfFile}
                zipFile={zipFile}
                metrics={metrics}
                linkedImages={linkedImages}
              />
            </div>

            <div className="mt-1">
              <h3 className="font-display text-[12px] font-bold tracking-tight text-slate-900">
                {getDropzoneHeading()}
              </h3>
              <p className="mx-auto mt-0.5 max-w-[280px] truncate text-[10.5px] text-slate-500">
                {getDropzoneSubtext()}
              </p>
            </div>

            {/* Staged file chips in ZIP+PDF mode */}
            {mode === ProcessingMode.ZIP_PLUS_PDF &&
              (pdfFile || zipFile) &&
              !isRunning &&
              !isCompleted && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                  {pdfFile && (
                    <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] text-slate-800">
                      <Check className="h-2.5 w-2.5 text-emerald-600" />
                      <span className="max-w-[100px] truncate font-medium">
                        {pdfFile.name}
                      </span>
                      <span className="font-mono-tabular text-[9.5px] text-slate-400">
                        {formatBytes(pdfFile.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPdfFile(null)}
                        aria-label="Quitar PDF"
                        className="text-slate-400 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  )}
                  {zipFile && (
                    <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] text-slate-800">
                      <Check className="h-2.5 w-2.5 text-emerald-600" />
                      <span className="max-w-[100px] truncate font-medium">
                        {zipFile.name}
                      </span>
                      <span className="font-mono-tabular text-[9.5px] text-slate-400">
                        {formatBytes(zipFile.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setZipFile(null)}
                        aria-label="Quitar ZIP"
                        className="text-slate-400 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

            {/* Primary Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <input
                ref={unifiedInputRef}
                type="file"
                multiple={mode === ProcessingMode.ZIP_PLUS_PDF}
                accept={
                  mode === ProcessingMode.ZIP_PLUS_PDF
                    ? '.pdf,.zip,application/pdf,application/zip,application/x-zip-compressed'
                    : '.pdf,.zip,application/pdf,application/zip'
                }
                className="sr-only"
                onChange={(e) => {
                  void handleIncomingFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  void handleIncomingFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                className="sr-only"
                onChange={(e) => {
                  void handleIncomingFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              {!isRunning && !isCompleted && (
                <>
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    <span>{pdfFile ? 'Cambiar PDF' : 'Seleccionar PDF'}</span>
                  </motion.button>

                  {mode === ProcessingMode.ZIP_PLUS_PDF && (
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => zipInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 whitespace-nowrap cursor-pointer"
                    >
                      <FolderArchive className="h-3 w-3 text-slate-600" />
                      <span>{zipFile ? 'Cambiar ZIP' : 'Seleccionar ZIP'}</span>
                    </motion.button>
                  )}

                  {mode === ProcessingMode.ZIP_PLUS_PDF && pdfFile && !zipFile && (
                    <button
                      type="button"
                      onClick={() =>
                        void startRealProcessing(ProcessingMode.PDF_DIRECT, pdfFile, null)
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Play className="h-2.5 w-2.5" />
                      <span>Solo PDF</span>
                    </button>
                  )}
                </>
              )}

              {isCompleted && (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Nueva digitalización</span>
                </motion.button>
              )}
            </div>
          </div>
        </section>

        {/* Activity Panel */}
        <AnimatePresence initial={false}>
          {showActivity && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProcessActivityPanel
                mode={mode}
                stage={stage}
                metrics={metrics}
                pdfFile={pdfFile}
                zipFile={zipFile}
                linkedImages={linkedImages}
                errorMessage={errorMessage}
                onRetry={handleReset}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}
