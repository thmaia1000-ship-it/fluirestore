import { DEFAULT_CROP_TRANSFORM, type CropTransform } from './cropMath';

export interface SlotPhoto {
  id: string;
  file: Blob;
  fileName: string;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  transform: CropTransform;
  stripEnabled?: boolean;
  stripText?: string;
}

export interface SlotPhotoDefaults {
  stripEnabled?: boolean;
  stripText?: string;
}

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ACCEPTED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export function isAcceptedImageFile(file: File): boolean {
  if (file.type && ACCEPTED_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return ACCEPTED_EXTENSIONS.test(file.name);
}

function createPhotoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `photo-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readImageDimensions(objectUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        reject(new Error('Dimensões inválidas da imagem.'));
      }
    };
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem selecionada.'));
    img.src = objectUrl;
  });
}

/** Loads a local JPG, PNG, or WebP file in-browser without uploading externally. */
export async function loadSlotPhotoFromFile(
  file: File,
  defaults?: SlotPhotoDefaults,
): Promise<SlotPhoto> {
  if (!isAcceptedImageFile(file)) {
    throw new Error(`Formato não suportado (${file.name}). Use JPG, PNG ou WebP.`);
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const { width, height } = await readImageDimensions(objectUrl);
    return {
      id: createPhotoId(),
      file,
      fileName: file.name,
      objectUrl,
      naturalWidth: width,
      naturalHeight: height,
      transform: { ...DEFAULT_CROP_TRANSFORM },
      stripEnabled: Boolean(defaults?.stripEnabled),
      stripText: defaults?.stripText ?? '',
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/** Clones a SlotPhoto with an independent objectUrl while keeping its exact crop transform. */
export function cloneSlotPhoto(photo: SlotPhoto): SlotPhoto {
  return {
    id: createPhotoId(),
    file: photo.file,
    fileName: photo.fileName,
    objectUrl: URL.createObjectURL(photo.file),
    naturalWidth: photo.naturalWidth,
    naturalHeight: photo.naturalHeight,
    transform: { ...photo.transform },
    stripEnabled: Boolean(photo.stripEnabled),
    stripText: photo.stripText ?? '',
  };
}
