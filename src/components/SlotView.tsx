import { ArrowLeftRight, ImagePlus, Minus, Plus } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  BACKGROUND_BLUR_MM,
  CONTAIN_MAX_ZOOM,
  CONTAIN_MIN_ZOOM,
  getBackgroundRenderMetrics,
  getContainRenderMetrics,
  type CropTransform,
} from '../lib/cropMath';
import type { SlotPhoto } from '../lib/imageLoader';
import {
  BOTTOM_STRIP_HEIGHT_MM,
  BOTTOM_STRIP_TEXT_WIDTH_MM,
  BOTTOM_STRIP_Y_MM,
  CORNER_RADIUS_MM,
  CUT_OUTLINE_INSET_MM,
  CUT_OUTLINE_MM,
  getBottomStripFontSizeMm,
  getVisibleBottomStripText,
  GUIDE_INSET_X_MM,
  GUIDE_INSET_Y_MM,
  GUIDE_SIZE_MM,
  SLOT_HEIGHT_MM,
  SLOT_WIDTH_MM,
  type SlotRect,
} from '../lib/layout';

interface CutOutlineSvgProps {
  className?: string;
}

function CutOutlineSvg({ className }: CutOutlineSvgProps) {
  const innerW = SLOT_WIDTH_MM - CUT_OUTLINE_MM;
  const innerH = SLOT_HEIGHT_MM - CUT_OUTLINE_MM;
  const innerR = Math.max(0.5, CORNER_RADIUS_MM - CUT_OUTLINE_INSET_MM);
  return (
    <svg
      viewBox={`0 0 ${SLOT_WIDTH_MM} ${SLOT_HEIGHT_MM}`}
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
      aria-hidden="true"
    >
      <rect
        x={CUT_OUTLINE_INSET_MM}
        y={CUT_OUTLINE_INSET_MM}
        width={innerW}
        height={innerH}
        rx={innerR}
        ry={innerR}
        fill="none"
        stroke="#7a7a7a"
        strokeWidth={CUT_OUTLINE_MM}
      />
    </svg>
  );
}

interface PhotoLayerProps {
  photo: SlotPhoto;
  mode: 'editor' | 'print';
  pxPerMm: number;
}

function PhotoLayer({ photo, mode, pxPerMm }: PhotoLayerProps) {
  const bgMetrics = getBackgroundRenderMetrics(
    photo.naturalWidth,
    photo.naturalHeight,
    SLOT_WIDTH_MM,
    SLOT_HEIGHT_MM,
    photo.transform.rotation,
  );
  const fgMetrics = getContainRenderMetrics(
    photo.naturalWidth,
    photo.naturalHeight,
    GUIDE_SIZE_MM,
    GUIDE_SIZE_MM,
    photo.transform,
  );

  const blurValue =
    mode === 'print'
      ? `blur(${BACKGROUND_BLUR_MM}mm)`
      : `blur(${(BACKGROUND_BLUR_MM * pxPerMm).toFixed(2)}px)`;
  const stripText = getVisibleBottomStripText(photo);
  const stripFontSizeMm = stripText ? getBottomStripFontSizeMm(stripText) : 0;

  return (
    <>
      {/* Camada 1: mesma foto duplicada como fundo desfocado no molde completo */}
      <img
        src={photo.objectUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          position: 'absolute',
          left: `${(bgMetrics.centerXMm / SLOT_WIDTH_MM) * 100}%`,
          top: `${(bgMetrics.centerYMm / SLOT_HEIGHT_MM) * 100}%`,
          width: `${(bgMetrics.drawWidthMm / SLOT_WIDTH_MM) * 100}%`,
          height: `${(bgMetrics.drawHeightMm / SLOT_HEIGHT_MM) * 100}%`,
          maxWidth: 'none',
          maxHeight: 'none',
          transform: `translate(-50%, -50%) rotate(${bgMetrics.rotationDeg}deg)`,
          transformOrigin: 'center center',
          filter: blurValue,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      />

      {/* Camada 2: foto principal completa centralizada na área 5 × 5 cm */}
      <div
        style={{
          position: 'absolute',
          left: `${(GUIDE_INSET_X_MM / SLOT_WIDTH_MM) * 100}%`,
          top: `${(GUIDE_INSET_Y_MM / SLOT_HEIGHT_MM) * 100}%`,
          width: `${(GUIDE_SIZE_MM / SLOT_WIDTH_MM) * 100}%`,
          height: `${(GUIDE_SIZE_MM / SLOT_HEIGHT_MM) * 100}%`,
          overflow: 'hidden',
          pointerEvents: 'none',
        }}
      >
        <img
          src={photo.objectUrl}
          alt={photo.fileName}
          draggable={false}
          style={{
            position: 'absolute',
            left: `${(fgMetrics.centerXMm / GUIDE_SIZE_MM) * 100}%`,
            top: `${(fgMetrics.centerYMm / GUIDE_SIZE_MM) * 100}%`,
            width: `${(fgMetrics.drawWidthMm / GUIDE_SIZE_MM) * 100}%`,
            height: `${(fgMetrics.drawHeightMm / GUIDE_SIZE_MM) * 100}%`,
            maxWidth: 'none',
            maxHeight: 'none',
            transform: `translate(-50%, -50%) rotate(${fgMetrics.rotationDeg}deg)`,
            transformOrigin: 'center center',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />
      </div>

      {/* Camada 3: tarja branca inferior fora da zona 5 × 5 cm */}
      {stripText && (
        <div
          data-testid="slot-bottom-strip"
          style={{
            position: 'absolute',
            left: 0,
            width: '100%',
            top: `${(BOTTOM_STRIP_Y_MM / SLOT_HEIGHT_MM) * 100}%`,
            height: `${(BOTTOM_STRIP_HEIGHT_MM / SLOT_HEIGHT_MM) * 100}%`,
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              width: `${(BOTTOM_STRIP_TEXT_WIDTH_MM / SLOT_WIDTH_MM) * 100}%`,
              color: '#000000',
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.02em',
              textAlign: 'center',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontSize:
                mode === 'print'
                  ? `${stripFontSizeMm.toFixed(2)}mm`
                  : `${Math.max(5.5, stripFontSizeMm * pxPerMm).toFixed(2)}px`,
            }}
          >
            {stripText}
          </span>
        </div>
      )}
    </>
  );
}

export interface SlotViewProps {
  mode: 'editor' | 'print';
  rect: SlotRect;
  photo: SlotPhoto | null;
  pxPerMm?: number;
  isSelected?: boolean;
  isSwapSource?: boolean;
  isSwapMode?: boolean;
  showGuide5x5?: boolean;
  showCutOutline: boolean;
  onSelectSlot?: (index: number) => void;
  onEmptySlotClick?: (index: number) => void;
  onDropFiles?: (index: number, files: FileList) => void;
  onChangeTransform?: (index: number, transform: CropTransform) => void;
}

export const SlotView: React.FC<SlotViewProps> = ({
  mode,
  rect,
  photo,
  pxPerMm = 1,
  isSelected = false,
  isSwapSource = false,
  isSwapMode = false,
  showGuide5x5 = false,
  showCutOutline,
  onSelectSlot,
  onEmptySlotClick,
  onDropFiles,
  onChangeTransform,
}) => {
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const dragState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    moved: boolean;
  } | null>(null);

  const latestWheelPropsRef = useRef({
    photo,
    isSwapMode,
    index: rect.index,
    onSelectSlot,
    onChangeTransform,
  });
  latestWheelPropsRef.current = {
    photo,
    isSwapMode,
    index: rect.index,
    onSelectSlot,
    onChangeTransform,
  };

  useEffect(() => {
    if (mode !== 'editor') return;
    const el = slotRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const current = latestWheelPropsRef.current;
      if (!current.photo || current.isSwapMode) return;
      if (e.deltaY === 0) return;

      e.preventDefault();
      current.onSelectSlot?.(current.index);
      const step = Math.max(-0.25, Math.min(0.25, -e.deltaY * 0.0018));
      const nextZoom = Math.min(
        CONTAIN_MAX_ZOOM,
        Math.max(
          CONTAIN_MIN_ZOOM,
          Number((current.photo.transform.zoom + step).toFixed(2)),
        ),
      );
      current.onChangeTransform?.(current.index, {
        ...current.photo.transform,
        zoom: nextZoom,
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [mode]);

  if (mode === 'print') {
    if (!photo) {
      return null;
    }

    return (
      <div
        style={{
          position: 'absolute',
          left: `${rect.x}mm`,
          top: `${rect.y}mm`,
          width: `${rect.width}mm`,
          height: `${rect.height}mm`,
          borderRadius: `${rect.cornerRadius}mm`,
          overflow: 'hidden',
          backgroundColor: '#ffffff',
        }}
      >
        <PhotoLayer photo={photo} mode="print" pxPerMm={pxPerMm} />
        {showCutOutline && <CutOutlineSvg />}
      </div>
    );
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isFileDragOver) {
        setIsFileDragOver(true);
      }
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsFileDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsFileDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles?.(rect.index, e.dataTransfer.files);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (isSwapMode) {
      onSelectSlot?.(rect.index);
      return;
    }

    if (!photo) {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    onSelectSlot?.(rect.index);

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStateRef.current = {
        startDist: Math.max(1, dist),
        startZoom: photo.transform.zoom,
      };
      dragState.current = null;
      setIsPanning(false);
      return;
    }

    if (activePointersRef.current.size === 1) {
      pinchStateRef.current = null;
      dragState.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startOffsetX: photo.transform.offsetX,
        startOffsetY: photo.transform.offsetY,
        moved: false,
      };
      setIsPanning(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStateRef.current && photo) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = Math.min(
        CONTAIN_MAX_ZOOM,
        Math.max(
          CONTAIN_MIN_ZOOM,
          Number(
            (
              pinchStateRef.current.startZoom *
              (dist / pinchStateRef.current.startDist)
            ).toFixed(2),
          ),
        ),
      );
      onChangeTransform?.(rect.index, {
        ...photo.transform,
        zoom: nextZoom,
      });
      return;
    }

    const state = dragState.current;
    if (!state || !photo || state.pointerId !== e.pointerId) return;

    const dxPx = e.clientX - state.startX;
    const dyPx = e.clientY - state.startY;
    if (Math.hypot(dxPx, dyPx) > 2) {
      state.moved = true;
    }

    const scale = Math.max(0.1, pxPerMm);
    onChangeTransform?.(rect.index, {
      ...photo.transform,
      offsetX: state.startOffsetX + dxPx / scale,
      offsetY: state.startOffsetY + dyPx / scale,
    });
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }

    const state = dragState.current;
    if (state && state.pointerId === e.pointerId) {
      dragState.current = null;
      setIsPanning(false);
    }
  };

  const adjustZoomBy = (delta: number) => {
    if (!photo) return;
    const nextZoom = Math.min(
      CONTAIN_MAX_ZOOM,
      Math.max(
        CONTAIN_MIN_ZOOM,
        Number((photo.transform.zoom + delta).toFixed(2)),
      ),
    );
    onSelectSlot?.(rect.index);
    onChangeTransform?.(rect.index, {
      ...photo.transform,
      zoom: nextZoom,
    });
  };

  const handleClick = () => {
    if (isSwapMode) {
      onSelectSlot?.(rect.index);
      return;
    }
    if (!photo) {
      onEmptySlotClick?.(rect.index);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (isSwapMode) {
        onSelectSlot?.(rect.index);
      } else if (photo) {
        onSelectSlot?.(rect.index);
      } else {
        onEmptySlotClick?.(rect.index);
      }
    }
  };

  return (
    <div
      ref={slotRef}
      role="button"
      tabIndex={0}
      aria-label={
        photo
          ? `Molde ${rect.index + 1}: ${photo.fileName}`
          : `Molde ${rect.index + 1} vazio — clique ou arraste uma foto`
      }
      data-slot-index={rect.index}
      data-slot-filled={photo ? 'true' : 'false'}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className="group focus:outline-none"
      style={{
        position: 'absolute',
        left: `${rect.x * pxPerMm}px`,
        top: `${rect.y * pxPerMm}px`,
        width: `${rect.width * pxPerMm}px`,
        height: `${rect.height * pxPerMm}px`,
        borderRadius: `${rect.cornerRadius * pxPerMm}px`,
        overflow: 'hidden',
        touchAction: photo && !isSwapMode ? 'none' : 'auto',
        cursor: isSwapMode
          ? 'pointer'
          : photo
            ? isPanning
              ? 'grabbing'
              : 'grab'
            : 'pointer',
        backgroundColor: photo ? '#ffffff' : isFileDragOver ? '#fbf0ee' : '#fcfaf8',
        boxShadow: isSwapSource
          ? '0 0 0 2.5px #c58b3c, 0 6px 14px rgba(197, 139, 60, 0.25)'
          : isSelected
            ? '0 0 0 2.5px #b86b77, 0 6px 14px rgba(184, 107, 119, 0.22)'
            : isFileDragOver
              ? '0 0 0 2.5px #7e9a8b'
              : undefined,
      }}
    >
      {photo ? (
        <PhotoLayer photo={photo} mode="editor" pxPerMm={pxPerMm} />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center border border-dashed text-center transition-colors"
          style={{
            borderRadius: 'inherit',
            borderColor: isFileDragOver ? '#7e9a8b' : '#dfd2c8',
            padding: '4px',
          }}
        >
          <span
            className="mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold sm:h-6 sm:w-6"
            style={{ backgroundColor: '#f3eae4', color: '#8f756d' }}
          >
            {rect.index + 1}
          </span>
          <ImagePlus
            className="mb-1 h-4 w-4 text-[#b86b77]/80 transition-transform group-hover:scale-110 sm:h-5 sm:w-5"
            aria-hidden="true"
          />
          <span className="hidden text-[10px] font-medium leading-tight text-[#8f756d] sm:block">
            Clique ou arraste
          </span>
        </div>
      )}

      {/* Editor-only 5 x 5 cm centered guide */}
      {showGuide5x5 && (
        <div
          data-testid="guide-5x5"
          style={{
            position: 'absolute',
            left: `${(GUIDE_INSET_X_MM / SLOT_WIDTH_MM) * 100}%`,
            top: `${(GUIDE_INSET_Y_MM / SLOT_HEIGHT_MM) * 100}%`,
            width: `${(GUIDE_SIZE_MM / SLOT_WIDTH_MM) * 100}%`,
            height: `${(GUIDE_SIZE_MM / SLOT_HEIGHT_MM) * 100}%`,
            border: '1.5px dashed rgba(255, 255, 255, 0.92)',
            boxShadow:
              '0 0 0 1px rgba(145, 84, 96, 0.65), inset 0 0 0 1px rgba(145, 84, 96, 0.35)',
            pointerEvents: 'none',
          }}
        >
          <span
            className="absolute right-1 top-1 whitespace-nowrap rounded px-1 py-0.5 text-[8px] font-semibold tracking-tight sm:text-[9px]"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.84)',
              color: '#7d4450',
            }}
          >
            5 × 5 cm
          </span>
        </div>
      )}

      {photo && showCutOutline && <CutOutlineSvg />}

      {photo && (
        <span
          className="pointer-events-none absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold opacity-0 transition-opacity group-hover:opacity-100"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.88)',
            color: '#5a4540',
          }}
        >
          #{rect.index + 1}
        </span>
      )}

      {photo && !isSwapMode && (
        <div
          className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-[#e6dad0] px-1 py-0.5 shadow-sm transition-opacity ${
            getVisibleBottomStripText(photo) ? 'bottom-[11%]' : 'bottom-1.5'
          } ${
            isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label={`Diminuir zoom do molde ${rect.index + 1}`}
            onClick={() => adjustZoomBy(-0.15)}
            disabled={photo.transform.zoom <= CONTAIN_MIN_ZOOM}
            className="flex h-5 w-5 items-center justify-center rounded-full text-[#5a4540] transition hover:bg-[#f3e9e3] disabled:opacity-35"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-[30px] text-center text-[9px] font-semibold tabular-nums text-[#5a4540]">
            {Math.round(photo.transform.zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label={`Aumentar zoom do molde ${rect.index + 1}`}
            onClick={() => adjustZoomBy(0.15)}
            disabled={photo.transform.zoom >= CONTAIN_MAX_ZOOM}
            className="flex h-5 w-5 items-center justify-center rounded-full text-[#5a4540] transition hover:bg-[#f3e9e3] disabled:opacity-35"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      )}

      {isSwapMode && !isSwapSource && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity"
          style={{ backgroundColor: 'rgba(255, 249, 245, 0.35)' }}
        >
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-sm"
            style={{ backgroundColor: '#ffffff', color: '#9c6621' }}
          >
            <ArrowLeftRight className="h-3 w-3" />
            Trocar aqui
          </span>
        </div>
      )}
    </div>
  );
};
