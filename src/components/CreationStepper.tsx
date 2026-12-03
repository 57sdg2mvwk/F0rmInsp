import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { ProcessStage, ProcessingMode } from '../types/digitization';

interface CreationStepperProps {
  mode: ProcessingMode;
  stage: ProcessStage;
}

export function CreationStepper({ mode, stage }: CreationStepperProps) {
  const getActiveStepIndex = (): number => {
    switch (stage) {
      case ProcessStage.IDLE:
      case ProcessStage.STAGED:
      case ProcessStage.ERROR:
        return 0;
      case ProcessStage.UPLOADING:
      case ProcessStage.EXTRACTING:
      case ProcessStage.LINKING:
        return 1;
      case ProcessStage.COMPLETED:
        return 2;
      default:
        return 0;
    }
  };

  const activeIndex = getActiveStepIndex();
  const isCompletedAll = stage === ProcessStage.COMPLETED;

  const steps = [
    {
      number: 1,
      label: mode === ProcessingMode.ZIP_PLUS_PDF ? 'PDF + ZIP' : 'PDF',
    },
    {
      number: 2,
      label: 'Preparación',
    },
    {
      number: 3,
      label: 'Resultado',
    },
  ];

  const progressRatio = isCompletedAll ? 1 : activeIndex === 1 ? 0.5 : 0;

  return (
    <section
      aria-label="Flujo de creación"
      className="rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[9.5px] font-semibold tracking-[0.07em] uppercase text-slate-500">
          Flujo de creación
        </span>
        <span className="text-[9.5px] font-medium text-slate-400 whitespace-nowrap">
          {mode === ProcessingMode.ZIP_PLUS_PDF ? 'PDF + ZIP' : 'Solo PDF'}
        </span>
      </div>

      <div className="relative flex items-center justify-between gap-1">
        {/* Background track */}
        <div
          className="pointer-events-none absolute top-2.5 left-3 right-3 h-[1.5px] bg-slate-200"
          aria-hidden="true"
        >
          <motion.div
            className="h-full origin-left bg-slate-900"
            initial={false}
            animate={{ scaleX: progressRatio }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {steps.map((step, index) => {
          const isDone = isCompletedAll || index < activeIndex;
          const isCurrent = !isCompletedAll && index === activeIndex;

          return (
            <div
              key={step.number}
              className="relative z-10 flex items-center gap-1.5 bg-slate-50/95 pr-1.5 last:pr-0 first:pl-0 pl-1 rounded"
            >
              <motion.div
                initial={false}
                animate={{
                  scale: isCurrent ? 1.04 : 1,
                  backgroundColor: isDone || isCurrent ? '#0f172a' : '#ffffff',
                  borderColor: isDone || isCurrent ? '#0f172a' : '#cbd5e1',
                  color: isDone || isCurrent ? '#ffffff' : '#64748b',
                }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9.5px] font-semibold font-mono-tabular"
              >
                {isDone ? (
                  <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                ) : (
                  <span>{step.number}</span>
                )}
              </motion.div>

              <span
                className={`text-[10.5px] leading-none font-medium whitespace-nowrap transition-colors duration-200 ${
                  isDone || isCurrent ? 'text-slate-900 font-semibold' : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
