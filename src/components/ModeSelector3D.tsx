import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Check, FileText, Layers } from 'lucide-react';
import { ProcessingMode } from '../types/digitization';

interface ModeSelector3DProps {
  mode: ProcessingMode;
  onChangeMode: (mode: ProcessingMode) => void;
  disabled?: boolean;
}

interface ModeCheckboxCardProps {
  active: boolean;
  disabled?: boolean;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

function ModeCheckboxCard({
  active,
  disabled,
  title,
  subtitle,
  icon,
  onSelect,
}: ModeCheckboxCardProps) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [4, -4]), {
    stiffness: 340,
    damping: 28,
  });
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-5, 5]), {
    stiffness: 340,
    damping: 28,
  });

  const handleMouseMove = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div className="perspective-stage">
      <motion.button
        ref={cardRef}
        type="button"
        disabled={disabled}
        onClick={onSelect}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        whileTap={disabled ? undefined : { scale: 0.985 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        aria-pressed={active}
        className={`group flex w-full items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 ${
          active
            ? 'bg-slate-50 border-[1.5px] border-slate-900'
            : 'bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <div
          className="flex min-w-0 items-center gap-1.5 preserve-3d"
          style={{ transform: 'translateZ(6px)' }}
        >
          <div
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
              active
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 group-hover:text-slate-900'
            }`}
          >
            {icon}
          </div>

          <div className="min-w-0">
            <div className="font-display text-[11px] leading-tight font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {title}
            </div>
            <div className="text-[9.5px] leading-tight text-slate-500 whitespace-nowrap">
              {subtitle}
            </div>
          </div>
        </div>

        {/* Compact Animated Checkbox */}
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{
            backgroundColor: active ? '#0f172a' : '#ffffff',
            borderColor: active ? '#0f172a' : '#cbd5e1',
            scale: active ? 1 : 0.96,
          }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          style={{ transform: 'translateZ(10px)' }}
          className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border"
        >
          <motion.span
            initial={false}
            animate={{
              scale: active ? 1 : 0.4,
              opacity: active ? 1 : 0,
            }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center justify-center text-white"
          >
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </motion.span>
        </motion.span>
      </motion.button>
    </div>
  );
}

export function ModeSelector3D({
  mode,
  onChangeMode,
  disabled = false,
}: ModeSelector3DProps) {
  return (
    <section aria-labelledby="mode-selector-heading">
      <div className="mb-1.5 flex items-center justify-between">
        <h2
          id="mode-selector-heading"
          className="text-[9.5px] font-semibold tracking-[0.07em] uppercase text-slate-500"
        >
          Modo de procesamiento
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <ModeCheckboxCard
          active={mode === ProcessingMode.PDF_DIRECT}
          disabled={disabled}
          title="PDF directo"
          subtitle="Solo PDF"
          icon={<FileText className="h-3 w-3" />}
          onSelect={() => onChangeMode(ProcessingMode.PDF_DIRECT)}
        />

        <ModeCheckboxCard
          active={mode === ProcessingMode.ZIP_PLUS_PDF}
          disabled={disabled}
          title="ZIP + PDF"
          subtitle="Calidad original"
          icon={<Layers className="h-3 w-3" />}
          onSelect={() => onChangeMode(ProcessingMode.ZIP_PLUS_PDF)}
        />
      </div>
    </section>
  );
}
