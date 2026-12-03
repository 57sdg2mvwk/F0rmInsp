import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Check, FileText, FolderArchive, Sparkles } from 'lucide-react';
import {
  InspectedFile,
  LinkedInspectionImage,
  ProcessMetrics,
  ProcessStage,
  ProcessingMode,
} from '../types/digitization';

interface SpatialDocumentStage3DProps {
  mode: ProcessingMode;
  stage: ProcessStage;
  isDragging: boolean;
  pdfFile: InspectedFile | null;
  zipFile: InspectedFile | null;
  metrics: ProcessMetrics;
  linkedImages: LinkedInspectionImage[];
}

export function SpatialDocumentStage3D({
  mode,
  stage,
  isDragging,
  pdfFile,
  zipFile,
  metrics,
}: SpatialDocumentStage3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [10, -10]), {
    stiffness: 240,
    damping: 26,
  });
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-14, 14]), {
    stiffness: 240,
    damping: 26,
  });

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const isProcessing =
    stage === ProcessStage.UPLOADING ||
    stage === ProcessStage.EXTRACTING ||
    stage === ProcessStage.LINKING;
  const isCompleted = stage === ProcessStage.COMPLETED;
  const showZipLayer = mode === ProcessingMode.ZIP_PLUS_PDF;

  const progressRingRadius = 20;
  const progressCircumference = 2 * Math.PI * progressRingRadius;
  const strokeDashoffset =
    progressCircumference - (metrics.progress / 100) * progressCircumference;

  return (
    <div
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="perspective-stage relative mx-auto flex h-24 w-full max-w-[220px] items-center justify-center select-none"
      aria-hidden="true"
    >
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        animate={{
          y: isDragging ? -5 : isProcessing ? -2 : isCompleted ? -1 : [0, -3.5, 0],
          rotateZ: isProcessing ? -2 : 0,
        }}
        transition={
          isProcessing || isDragging || isCompleted
            ? { duration: 0.3, ease: [0.16, 1, 0.3, 1] }
            : { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative flex h-24 w-44 items-center justify-center preserve-3d"
      >
        {/* Back blueprint support plate */}
        <motion.div
          animate={{
            x: isDragging ? -12 : isCompleted ? -6 : -8,
            y: isDragging ? 6 : 4,
            rotateZ: isDragging ? -10 : -5,
          }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ transform: 'translateZ(-14px)' }}
          className="absolute h-22 w-17 rounded-lg border border-slate-200 bg-slate-50"
        />

        {/* Secondary intermediate sheet */}
        <motion.div
          animate={{
            x: isDragging ? 11 : isCompleted ? 5 : 6,
            y: isDragging ? 4 : 3,
            rotateZ: isDragging ? 8 : 4,
          }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ transform: 'translateZ(6px)' }}
          className="absolute h-22 w-17 rounded-lg border border-slate-200 bg-white"
        />

        {/* Main 3D PDF Document Card */}
        <motion.div
          animate={{
            scale: isDragging ? 1.04 : 1,
            x: showZipLayer ? -16 : 0,
          }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          style={{ transform: 'translateZ(24px)' }}
          className={`relative h-22 w-17 overflow-hidden rounded-lg border bg-white p-2 transition-colors duration-200 ${
            pdfFile || isDragging || isCompleted ? 'border-slate-900' : 'border-slate-300'
          }`}
        >
          {/* Folded page corner */}
          <div className="absolute top-0 right-0 h-3.5 w-3.5 bg-slate-100 rounded-bl-md border-b border-l border-slate-200" />

          <div className="flex items-center gap-1">
            <div
              className={`flex h-4.5 w-4.5 items-center justify-center rounded ${
                pdfFile || isCompleted ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <FileText className="h-2.5 w-2.5" />
            </div>
            <span className="font-mono-tabular text-[8px] font-semibold tracking-wider text-slate-700">
              PDF
            </span>
          </div>

          <div className="mt-2 space-y-1">
            <div className="h-1 w-10 rounded-full bg-slate-200" />
            <div className="h-1 w-8 rounded-full bg-slate-100" />
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              <div className="h-4.5 rounded border border-slate-100 bg-slate-50" />
              <div className="h-4.5 rounded border border-slate-100 bg-slate-50" />
            </div>
          </div>

          {stage === ProcessStage.UPLOADING && (
            <motion.div
              initial={{ scaleY: 0 }}
              animate={{ scaleY: metrics.progress / 100 }}
              transition={{ duration: 0.15 }}
              className="pointer-events-none absolute inset-x-0 bottom-0 h-full origin-bottom bg-slate-900/[0.06]"
            />
          )}

          {isProcessing && (
            <motion.div
              animate={{ y: [-6, 88, -6] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-3.5 bg-gradient-to-b from-transparent via-blue-500/20 to-blue-600/55 border-b border-blue-500"
            />
          )}
        </motion.div>

        {/* Floating 3D ZIP Archive Module */}
        {showZipLayer && (
          <motion.div
            initial={{ opacity: 0, x: 8, scale: 0.85 }}
            animate={{
              opacity: 1,
              x: isDragging ? 30 : 24,
              y: isDragging ? -4 : 3,
              scale: 1,
              rotateZ: isDragging ? 7 : 4,
            }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            style={{ transform: 'translateZ(38px)' }}
            className={`absolute h-16 w-15 rounded-lg border bg-white p-2 ${
              zipFile || isCompleted ? 'border-slate-900' : 'border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div
                className={`flex h-4.5 w-4.5 items-center justify-center rounded ${
                  zipFile || isCompleted ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <FolderArchive className="h-2.5 w-2.5" />
              </div>
              <span className="font-mono-tabular text-[7.5px] font-semibold text-slate-500">
                ZIP
              </span>
            </div>
            <div className="mt-2 space-y-1">
              <div className="h-1 w-full rounded-full bg-slate-200" />
              <div className="pt-0.5 flex items-center gap-0.5">
                <Sparkles className="h-2 w-2 text-slate-400" />
                <span className="text-[7px] font-semibold text-slate-500">
                  RAW
                </span>
              </div>
            </div>
          </motion.div>
        )}

        {/* Detaching 3D Extracted Image Frames while scanning */}
        {(stage === ProcessStage.EXTRACTING || stage === ProcessStage.LINKING) && (
          <>
            {[0, 1].map((idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: 0, y: 6, scale: 0.75 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  x: [0, 42 + idx * 10, 56 + idx * 12],
                  y: [6, -10 + idx * 18, -16 + idx * 20],
                  scale: [0.75, 1, 0.92],
                }}
                transition={{
                  duration: 1.5,
                  delay: idx * 0.5,
                  repeat: Infinity,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{ transform: 'translateZ(48px)' }}
                className="pointer-events-none absolute h-8 w-10 overflow-hidden rounded border border-slate-300 bg-white p-0.5"
              >
                <div className="h-full w-full rounded-xs bg-slate-100 flex items-center justify-center">
                  <div className="h-2 w-2 rounded-full bg-slate-300" />
                </div>
              </motion.div>
            ))}
          </>
        )}

        {/* Flat-bordered 3D Progress Ring Overlay while Processing */}
        {isProcessing && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ transform: 'translateZ(56px)' }}
            className="absolute -right-3 -bottom-1 flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white/95"
          >
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r={progressRingRadius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="3"
              />
              <motion.circle
                cx="24"
                cy="24"
                r={progressRingRadius}
                fill="none"
                stroke="#0f172a"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={progressCircumference}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.2, ease: 'linear' }}
              />
            </svg>
            <span className="font-mono-tabular absolute text-[9.5px] font-bold text-slate-900">
              {Math.round(metrics.progress)}%
            </span>
          </motion.div>
        )}

        {/* Clean 3D Completion Check Badge when Done */}
        {isCompleted && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            style={{ transform: 'translateZ(52px)' }}
            className="absolute -right-1 -bottom-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white"
          >
            <Check className="h-4 w-4 stroke-[2.75]" />
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
