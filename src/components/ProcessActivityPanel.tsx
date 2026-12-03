import { motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  InspectedFile,
  LinkedInspectionImage,
  ProcessMetrics,
  ProcessStage,
  ProcessingMode,
} from '../types/digitization';
import { formatBytes } from '../utils/fileInspector';

interface ProcessActivityPanelProps {
  mode: ProcessingMode;
  stage: ProcessStage;
  metrics: ProcessMetrics;
  pdfFile: InspectedFile | null;
  zipFile: InspectedFile | null;
  linkedImages: LinkedInspectionImage[];
  errorMessage: string | null;
  onRetry: () => void;
}

interface ActivityStep {
  id: string;
  label: string;
  detail: string;
  status: 'pending' | 'active' | 'done';
}

export function ProcessActivityPanel({
  mode,
  stage,
  metrics,
  pdfFile,
  zipFile,
  errorMessage,
  onRetry,
}: ProcessActivityPanelProps) {
  const isRunning =
    stage === ProcessStage.UPLOADING ||
    stage === ProcessStage.EXTRACTING ||
    stage === ProcessStage.LINKING;
  const isCompleted = stage === ProcessStage.COMPLETED;

  const getStageHeadline = (): string => {
    switch (stage) {
      case ProcessStage.IDLE:
        return 'Listo para recibir documentos';
      case ProcessStage.STAGED:
        return 'Archivos preparados';
      case ProcessStage.UPLOADING:
        return 'Cargando documento';
      case ProcessStage.EXTRACTING:
        return mode === ProcessingMode.ZIP_PLUS_PDF
          ? 'Extrayendo paquete ZIP'
          : 'Analizando estructura PDF';
      case ProcessStage.LINKING:
        return 'Finalizando preparación';
      case ProcessStage.COMPLETED:
        return 'Carga completada';
      case ProcessStage.ERROR:
        return 'Error de validación';
    }
  };

  const getSteps = (): ActivityStep[] => {
    const step1Done =
      stage === ProcessStage.EXTRACTING ||
      stage === ProcessStage.LINKING ||
      isCompleted;
    const step2Done = stage === ProcessStage.LINKING || isCompleted;
    const step3Done = isCompleted;

    const step1Active = stage === ProcessStage.UPLOADING;
    const step2Active = stage === ProcessStage.EXTRACTING;
    const step3Active = stage === ProcessStage.LINKING;

    return [
      {
        id: 'read',
        label: 'Lectura y carga',
        detail: isCompleted || step1Done
          ? formatBytes(metrics.totalBytes || (pdfFile?.size ?? 0) + (zipFile?.size ?? 0))
          : step1Active
          ? `${formatBytes(metrics.bytesTransferred)} / ${formatBytes(metrics.totalBytes)}`
          : 'Esperando archivo',
        status: step1Done ? 'done' : step1Active ? 'active' : 'pending',
      },
      {
        id: 'extract',
        label:
          mode === ProcessingMode.ZIP_PLUS_PDF
            ? 'Validación PDF + ZIP'
            : 'Análisis de capas PDF',
        detail: isCompleted || step2Done
          ? pdfFile?.pageCount
            ? `${pdfFile.pageCount} pág.`
            : 'Verificado'
          : step2Active
          ? 'Procesando...'
          : 'Pendiente',
        status: step2Done ? 'done' : step2Active ? 'active' : 'pending',
      },
      {
        id: 'ready',
        label: 'Preparación final',
        detail: step3Done
          ? `${metrics.elapsedSeconds.toFixed(2)} s`
          : step3Active
          ? 'Completando...'
          : 'Pendiente',
        status: step3Done ? 'done' : step3Active ? 'active' : 'pending',
      },
    ];
  };

  const steps = getSteps();
  const displayProgress = isCompleted ? 100 : Math.round(metrics.progress);

  return (
    <section
      aria-labelledby="activity-heading"
      className="rounded-xl border border-slate-200 bg-white p-2.5"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              isCompleted
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : stage === ProcessStage.ERROR
                ? 'border-red-200 bg-red-50 text-red-600'
                : isRunning
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : stage === ProcessStage.ERROR ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : isRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Activity className="h-3.5 w-3.5" />
            )}
          </div>

          <div className="min-w-0">
            <h2
              id="activity-heading"
              className="text-[9.5px] font-semibold tracking-[0.06em] uppercase text-slate-400"
            >
              Actividad del proceso
            </h2>
            <p className="font-display text-[11.5px] font-bold text-slate-900 truncate">
              {getStageHeadline()}
            </p>
          </div>
        </div>

        {(isRunning || isCompleted) && (
          <span
            className={`font-mono-tabular shrink-0 text-[10.5px] font-bold ${
              isCompleted ? 'text-emerald-700' : 'text-slate-900'
            }`}
          >
            {displayProgress}%
          </span>
        )}
      </div>

      {/* Main Progress & Steps Body */}
      <div className="mt-2 space-y-2">
        {stage === ProcessStage.ERROR ? (
          <div className="rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-2 flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-red-700">
              {errorMessage ?? 'Selecciona un archivo PDF o ZIP válido.'}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-red-700 border border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200/85 bg-slate-50/55 p-2.5 space-y-2">
            {/* Main Progress Track */}
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90">
                {stage === ProcessStage.IDLE || stage === ProcessStage.STAGED ? (
                  <div
                    className={`h-full rounded-full ${
                      stage === ProcessStage.STAGED
                        ? 'w-1/4 bg-slate-400'
                        : 'w-0 bg-slate-900'
                    }`}
                  />
                ) : (
                  <motion.div
                    className={`h-full origin-left rounded-full ${
                      isCompleted ? 'bg-emerald-600' : 'bg-slate-900'
                    }`}
                    initial={false}
                    animate={{
                      scaleX: isCompleted
                        ? 1
                        : Math.max(0.04, metrics.progress / 100),
                    }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
              </div>

              {(isRunning || isCompleted) && (
                <div className="flex items-center justify-between text-[9.5px] text-slate-500 font-mono-tabular">
                  <span>
                    {formatBytes(metrics.bytesTransferred)} / {formatBytes(metrics.totalBytes)}
                  </span>
                  <span>
                    {isCompleted
                      ? `Listo · ${metrics.elapsedSeconds.toFixed(2)} s`
                      : metrics.transferRateMBps > 0
                      ? `${metrics.transferRateMBps.toFixed(1)} MB/s`
                      : `${metrics.elapsedSeconds.toFixed(1)} s`}
                  </span>
                </div>
              )}
            </div>

            {/* Step-by-Step Pipeline with Skeleton Shimmer */}
            <div className="space-y-1.5 border-t border-slate-200/70 pt-2">
              {steps.map((step, index) => {
                const isActive = step.status === 'active';
                const isDone = step.status === 'done';

                return (
                  <motion.div
                    key={step.id}
                    initial={false}
                    animate={{
                      opacity:
                        stage === ProcessStage.IDLE
                          ? 0.55
                          : step.status === 'pending'
                          ? 0.65
                          : 1,
                    }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[8.5px] font-bold font-mono-tabular transition-colors ${
                          isDone
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : isActive
                            ? 'border-slate-900 bg-white text-slate-900'
                            : 'border-slate-300 bg-white text-slate-400'
                        }`}
                      >
                        {isDone ? (
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        ) : isActive ? (
                          <motion.span
                            animate={{ scale: [0.7, 1.15, 0.7] }}
                            transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }}
                            className="h-1.5 w-1.5 rounded-full bg-slate-900"
                          />
                        ) : (
                          index + 1
                        )}
                      </span>

                      <span
                        className={`truncate text-[10.5px] ${
                          isDone || isActive
                            ? 'font-semibold text-slate-800'
                            : 'font-medium text-slate-500'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>

                    {isActive ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="skeleton-shimmer h-2 w-14 rounded-full" />
                        <span className="font-mono-tabular text-[9.5px] text-slate-500">
                          {step.detail}
                        </span>
                      </div>
                    ) : stage === ProcessStage.IDLE ? (
                      <div className="h-2 w-12 rounded-full bg-slate-200/75 shrink-0" />
                    ) : (
                      <span
                        className={`font-mono-tabular shrink-0 text-[9.5px] ${
                          isDone ? 'font-medium text-slate-700' : 'text-slate-400'
                        }`}
                      >
                        {step.detail}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
