import { InspectedFile, LinkedInspectionImage } from '../types/digitization';

export const MAX_FILE_SIZE_BYTES = 1024 * 1024 * 1024; // 1 GB

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export async function validatePdfHeader(file: File): Promise<InspectedFile> {
  const headerBuffer = await file.slice(0, 16).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuffer);
  const headerText = String.fromCharCode(...headerBytes.slice(0, 8));
  const validSignature = headerText.startsWith('%PDF-');
  const versionMatch = headerText.match(/%PDF-(\d\.\d)/);

  return {
    file,
    name: file.name,
    size: file.size,
    kind: 'pdf',
    pdfVersion: versionMatch ? versionMatch[1] : undefined,
    validSignature,
  };
}

export async function validateZipHeader(file: File): Promise<InspectedFile> {
  const headerBuffer = await file.slice(0, 4).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);
  const validSignature = bytes[0] === 0x50 && bytes[1] === 0x4b;

  return {
    file,
    name: file.name,
    size: file.size,
    kind: 'zip',
    validSignature,
  };
}

export async function readFileBytesWithProgress(
  file: File,
  onProgress: (bytesRead: number, totalBytes: number, rateMBps: number) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const total = file.size;
  const output = new Uint8Array(total);
  const chunkSize = Math.max(256 * 1024, Math.min(2 * 1024 * 1024, Math.ceil(total / 24)));
  const startTime = performance.now();
  let offset = 0;

  while (offset < total) {
    if (signal?.aborted) {
      throw new DOMException('Lectura cancelada', 'AbortError');
    }
    const end = Math.min(total, offset + chunkSize);
    const chunk = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    output.set(chunk, offset);
    offset = end;

    const elapsedSec = Math.max(0.001, (performance.now() - startTime) / 1000);
    const rateMBps = offset / (1024 * 1024) / elapsedSec;
    onProgress(offset, total, rateMBps);

    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  return output;
}

function measureImageDimensions(
  blob: Blob
): Promise<{ url: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
      } else {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export async function analyzeAndExtractPdf(
  bytes: Uint8Array,
  onImageExtracted?: (count: number) => void,
  signal?: AbortSignal
): Promise<{
  pageCount: number;
  imageObjectCount: number;
  images: LinkedInspectionImage[];
}> {
  const latin = new TextDecoder('latin1').decode(bytes);
  const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  const imageObjMatches = latin.match(/\/Subtype\s*\/Image\b/g);

  const pageCount = pageMatches ? pageMatches.length : 0;
  const imageObjectCount = imageObjMatches ? imageObjMatches.length : 0;

  // Scan binary for embedded JPEG streams (SOI: FF D8 FF ... EOI: FF D9)
  const extracted: LinkedInspectionImage[] = [];
  const maxImagesToExtract = 24;
  let pos = 0;

  while (pos < bytes.length - 4 && extracted.length < maxImagesToExtract) {
    if (signal?.aborted) {
      throw new DOMException('Extracción cancelada', 'AbortError');
    }

    if (bytes[pos] === 0xff && bytes[pos + 1] === 0xd8 && bytes[pos + 2] === 0xff) {
      let end = pos + 3;
      let foundEoi = false;
      const searchLimit = Math.min(bytes.length - 1, pos + 15 * 1024 * 1024);

      while (end < searchLimit) {
        if (bytes[end] === 0xff && bytes[end + 1] === 0xd9) {
          foundEoi = true;
          end += 2;
          break;
        }
        end += 1;
      }

      if (foundEoi && end - pos > 512) {
        const slice = bytes.slice(pos, end);
        const blob = new Blob([slice], { type: 'image/jpeg' });
        const measured = await measureImageDimensions(blob);

        if (measured && measured.width >= 32 && measured.height >= 32) {
          const idx = extracted.length + 1;
          const filename = `pdf_img_${String(idx).padStart(2, '0')}.jpg`;
          extracted.push({
            id: `pdf-${idx}-${pos}`,
            title: filename,
            filename,
            src: measured.url,
            resolution: `${measured.width} × ${measured.height} px`,
            pageNumber: pageCount > 0 ? Math.min(pageCount, idx) : null,
            source: 'Extraída PDF',
            sizeBytes: slice.byteLength,
            sizeLabel: formatBytes(slice.byteLength),
          });
          onImageExtracted?.(extracted.length);
        }
        pos = end;
        continue;
      }
    }
    pos += 1;
  }

  return {
    pageCount,
    imageObjectCount,
    images: extracted,
  };
}

function getMimeFromFilename(name: string): string | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return null;
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream no disponible en este navegador');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const safeCopy = new Uint8Array(data.byteLength);
  safeCopy.set(data);
  void writer.write(safeCopy);
  void writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

export async function analyzeAndExtractZip(
  bytes: Uint8Array,
  onImageExtracted?: (count: number) => void,
  signal?: AbortSignal
): Promise<{
  entryCount: number;
  images: LinkedInspectionImage[];
}> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (0x06054b50) from tail
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('No se encontró el directorio central del archivo ZIP.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  let ptr = centralDirOffset;
  let parsedEntries = 0;
  const images: LinkedInspectionImage[] = [];
  const maxImagesToExtract = 24;

  while (ptr + 46 <= bytes.length && parsedEntries < totalEntries) {
    if (signal?.aborted) {
      throw new DOMException('Extracción cancelada', 'AbortError');
    }

    const sig = view.getUint32(ptr, true);
    if (sig !== 0x02014b50) break;

    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const nameBytes = bytes.slice(ptr + 46, ptr + 46 + fileNameLen);
    const fullName = new TextDecoder('utf-8').decode(nameBytes);
    ptr += 46 + fileNameLen + extraLen + commentLen;
    parsedEntries += 1;

    // Skip directories and macOS resource forks
    if (fullName.endsWith('/') || fullName.includes('__MACOSX/')) continue;

    const mime = getMimeFromFilename(fullName);
    if (!mime || images.length >= maxImagesToExtract) continue;

    if (localHeaderOffset + 30 > bytes.length) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) continue;

    const rawSlice = bytes.subarray(dataStart, dataEnd);
    let imageBytes: Uint8Array | null = null;

    if (method === 0) {
      imageBytes = rawSlice;
    } else if (method === 8) {
      try {
        imageBytes = await decompressDeflateRaw(rawSlice);
      } catch {
        imageBytes = null;
      }
    }

    if (!imageBytes || imageBytes.byteLength === 0) continue;

    const copyForBlob = new Uint8Array(imageBytes.byteLength);
    copyForBlob.set(imageBytes);
    const blob = new Blob([copyForBlob], { type: mime });
    const measured = await measureImageDimensions(blob);

    if (measured) {
      const shortName = fullName.split('/').pop() || fullName;
      images.push({
        id: `zip-${images.length + 1}-${localHeaderOffset}`,
        title: shortName,
        filename: fullName,
        src: measured.url,
        resolution: `${measured.width} × ${measured.height} px`,
        pageNumber: null,
        source: 'Original ZIP',
        sizeBytes: imageBytes.byteLength,
        sizeLabel: formatBytes(imageBytes.byteLength),
      });
      onImageExtracted?.(images.length);
    }
  }

  return {
    entryCount: parsedEntries,
    images,
  };
}
