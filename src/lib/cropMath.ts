export interface CropTransform {
  zoom: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
}

export interface ImageRenderMetrics {
  drawWidthMm: number;
  drawHeightMm: number;
  centerXMm: number;
  centerYMm: number;
  rotationDeg: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export const DEFAULT_CROP_TRANSFORM: CropTransform = {
  zoom: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Axis-aligned extents (in mm) in the rotated image frame required to completely
 * cover a slot of size (slotW, slotH) rotated relative to the image by rotationDeg.
 */
export function getRequiredExtents(
  slotW: number,
  slotH: number,
  rotationDeg: number,
): { reqW: number; reqH: number } {
  const rad = degToRad(rotationDeg);
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  return {
    reqW: slotW * absCos + slotH * absSin,
    reqH: slotW * absSin + slotH * absCos,
  };
}

/**
 * Base scale (mm per image pixel) at zoom = 1 so the image fills the entire slot
 * without distortion at the given rotation angle.
 */
export function getBaseScaleMmPerPx(
  imgW: number,
  imgH: number,
  slotW: number,
  slotH: number,
  rotationDeg: number,
): number {
  if (imgW <= 0 || imgH <= 0) {
    throw new RangeError('Image dimensions must be positive');
  }
  const { reqW, reqH } = getRequiredExtents(slotW, slotH, rotationDeg);
  return Math.max(reqW / imgW, reqH / imgH);
}

/**
 * Clamps zoom to [1, 4] and projects (offsetX, offsetY) into the rotated image frame
 * so the image always covers every corner of the slot without leaving blank edges.
 */
export function clampTransform(
  imgW: number,
  imgH: number,
  slotW: number,
  slotH: number,
  transform: CropTransform,
): CropTransform {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(transform.zoom) ? transform.zoom : 1));
  const rotation = Number.isFinite(transform.rotation) ? transform.rotation : 0;

  const { reqW, reqH } = getRequiredExtents(slotW, slotH, rotation);
  const baseScale = getBaseScaleMmPerPx(imgW, imgH, slotW, slotH, rotation);
  const drawW = imgW * baseScale * zoom;
  const drawH = imgH * baseScale * zoom;

  const maxOffU = Math.max(0, (drawW - reqW) / 2);
  const maxOffV = Math.max(0, (drawH - reqH) / 2);

  const rad = degToRad(rotation);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rawX = Number.isFinite(transform.offsetX) ? transform.offsetX : 0;
  const rawY = Number.isFinite(transform.offsetY) ? transform.offsetY : 0;

  // Rotate slot-frame offset by -theta into image-local axes
  const offU = rawX * cos + rawY * sin;
  const offV = -rawX * sin + rawY * cos;

  const clampedU = Math.min(maxOffU, Math.max(-maxOffU, offU));
  const clampedV = Math.min(maxOffV, Math.max(-maxOffV, offV));

  // Rotate back by +theta into slot coordinates
  const offsetX = clampedU * cos - clampedV * sin;
  const offsetY = clampedU * sin + clampedV * cos;

  return {
    zoom,
    rotation,
    offsetX: Math.abs(offsetX) < 1e-9 ? 0 : offsetX,
    offsetY: Math.abs(offsetY) < 1e-9 ? 0 : offsetY,
  };
}

/**
 * Computes exact draw dimensions and center coordinates (in mm relative to slot top-left)
 * shared across preview CSS, print CSS, and PDF Canvas rendering.
 */
export function getImageRenderMetrics(
  imgW: number,
  imgH: number,
  slotW: number,
  slotH: number,
  transform: CropTransform,
): ImageRenderMetrics {
  const clamped = clampTransform(imgW, imgH, slotW, slotH, transform);
  const baseScale = getBaseScaleMmPerPx(imgW, imgH, slotW, slotH, clamped.rotation);
  const drawWidthMm = imgW * baseScale * clamped.zoom;
  const drawHeightMm = imgH * baseScale * clamped.zoom;

  return {
    drawWidthMm,
    drawHeightMm,
    centerXMm: slotW / 2 + clamped.offsetX,
    centerYMm: slotH / 2 + clamped.offsetY,
    rotationDeg: clamped.rotation,
  };
}
