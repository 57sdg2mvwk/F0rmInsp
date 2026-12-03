export enum ProcessingMode {
  PDF_DIRECT = 'pdf_direct',
  ZIP_PLUS_PDF = 'zip_plus_pdf',
}

export enum ProcessStage {
  IDLE = 'idle',
  STAGED = 'staged',
  UPLOADING = 'uploading',
  EXTRACTING = 'extracting',
  LINKING = 'linking',
  COMPLETED = 'completed',
  ERROR = 'error',
}

export interface InspectedFile {
  file: File;
  name: string;
  size: number;
  kind: 'pdf' | 'zip';
  pdfVersion?: string;
  pageCount?: number;
  imageObjectCount?: number;
  zipEntryCount?: number;
  validSignature: boolean;
}

export interface LinkedInspectionImage {
  id: string;
  title: string;
  filename: string;
  src: string;
  resolution: string;
  pageNumber: number | null;
  source: 'Original ZIP' | 'Extraída PDF';
  sizeBytes: number;
  sizeLabel: string;
}

export interface ProcessMetrics {
  progress: number;
  bytesTransferred: number;
  totalBytes: number;
  transferRateMBps: number;
  elapsedSeconds: number;
  extractedCount: number;
  totalImagesExpected: number;
}
