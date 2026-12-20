import { Camera } from 'lucide-react';
import React, { useRef } from 'react';
import {
  DEFAULT_CROP_TRANSFORM,
  getImageRenderMetrics,
  type CropTransform,
} from '../lib/cropMath';
import {
  buildMonthCalendarGrid,
  getRetroCalendarMonthFontSizeMm,
  getRetroCaptionFontSizeMm,
  getRetroPhotoWindowMm,
  RETRO_BORDER_MAP,
  RETRO_BORDER_THICKNESS_MM,
  RETRO_FILTER_MAP,
  RETRO_FORMAT_MAP,
  RETRO_MONTH_SHORT,
  RETRO_WEEKDAYS_SHORT,
  type RetroBorderColorId,
  type RetroFilterId,
  type RetroFormatId,
  type RetroTemplateMode,
} from '../lib/retroFormats';

export interface RetroCardPreviewData {
  objectUrl?: string | null;
  naturalWidth?: number;
  naturalHeight?: number;
  transform?: CropTransform;
  formatId: RetroFormatId;
  templateMode: RetroTemplateMode;
  caption: string;
  emoji: string;
  calendarMonth: number;
  calendarYear: number;
  borderColor: RetroBorderColorId;
  filter: RetroFilterId;
}

export interface RetroCardProps {
  data: RetroCardPreviewData;
  widthPx?: number;
  mode?: 'preview' | 'print';
  showCutGuide?: boolean;
  interactivePan?: boolean;
  onChangeTransform?: (next: CropTransform) => void;
  className?: string;
}

export const RetroCard: React.FC<RetroCardProps> = ({
  data,
  widthPx = 260,
  mode = 'preview',
  showCutGuide = false,
  interactivePan = false,
  onChangeTransform,
  className = '',
}) => {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const format = RETRO_FORMAT_MAP[data.formatId];
  const win = getRetroPhotoWindowMm(format);
  const borderHex = RETRO_BORDER_MAP[data.borderColor]?.hex ?? null;
  const cssFilter = RETRO_FILTER_MAP[data.filter]?.cssFilter ?? 'none';

  const isPrint = mode === 'print';
  const pxPerMm = isPrint ? 3.7795275591 : widthPx / format.widthMm;
  const heightPx = format.heightMm * pxPerMm;

  const transform = data.transform ?? DEFAULT_CROP_TRANSFORM;
  const hasImage = Boolean(
    data.objectUrl && data.naturalWidth && data.naturalHeight,
  );

  const metrics = hasImage
    ? getImageRenderMetrics(
        data.naturalWidth!,
        data.naturalHeight!,
        win.widthMm,
        win.heightMm,
        transform,
      )
    : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactivePan || !hasImage || !onChangeTransform) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: transform.offsetX,
      startOffsetY: transform.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || !onChangeTransform) return;
    const dxMm = (e.clientX - d.startX) / Math.max(0.1, pxPerMm);
    const dyMm = (e.clientY - d.startY) / Math.max(0.1, pxPerMm);
    onChangeTransform({
      ...transform,
      offsetX: d.startOffsetX + dxMm,
      offsetY: d.startOffsetY + dyMm,
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const outerStyle: React.CSSProperties = isPrint
    ? {
        position: 'relative',
        width: `${format.widthMm}mm`,
        height: `${format.heightMm}mm`,
        backgroundColor: '#ffffff',
        boxSizing: 'border-box',
        border: borderHex
          ? `${RETRO_BORDER_THICKNESS_MM}mm solid ${borderHex}`
          : showCutGuide
            ? '0.15mm solid #c9bdb5'
            : 'none',
        overflow: 'hidden',
      }
    : {
        position: 'relative',
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        backgroundColor: '#ffffff',
        boxSizing: 'border-box',
        border: borderHex
          ? `${Math.max(1.5, RETRO_BORDER_THICKNESS_MM * pxPerMm * 3)}px solid ${borderHex}`
          : showCutGuide
            ? '1px solid #d7cac1'
            : '1px solid rgba(235, 224, 215, 0.9)',
        overflow: 'hidden',
      };

  const weeks =
    data.templateMode === 'calendar'
      ? buildMonthCalendarGrid(data.calendarYear, data.calendarMonth)
      : [];
  const captionText = [data.caption.trim(), data.emoji].filter(Boolean).join(' ');
  const captionFontSizeMm = getRetroCaptionFontSizeMm(format, captionText);
  const monthFontSizeMm = getRetroCalendarMonthFontSizeMm(format);

  return (
    <div style={outerStyle} className={className}>
      {/* Photo window */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{
          position: 'absolute',
          left: `${(win.xMm / format.widthMm) * 100}%`,
          top: `${(win.yMm / format.heightMm) * 100}%`,
          width: `${(win.widthMm / format.widthMm) * 100}%`,
          height: `${(win.heightMm / format.heightMm) * 100}%`,
          overflow: 'hidden',
          backgroundColor: '#f6efe9',
          cursor: interactivePan && hasImage ? 'grab' : undefined,
          touchAction: interactivePan && hasImage ? 'none' : undefined,
        }}
      >
        {hasImage && metrics ? (
          <img
            src={data.objectUrl!}
            alt={data.caption || 'Foto retrô'}
            draggable={false}
            style={{
              position: 'absolute',
              left: `${(metrics.centerXMm / win.widthMm) * 100}%`,
              top: `${(metrics.centerYMm / win.heightMm) * 100}%`,
              width: `${(metrics.drawWidthMm / win.widthMm) * 100}%`,
              height: `${(metrics.drawHeightMm / win.heightMm) * 100}%`,
              maxWidth: 'none',
              maxHeight: 'none',
              transform: `translate(-50%, -50%) rotate(${metrics.rotationDeg}deg)`,
              transformOrigin: 'center center',
              filter: cssFilter,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#fbf0ee] via-[#faf7f4] to-[#edf3ef] p-3 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-[#b86b77] shadow-2xs ring-1 ring-[#eed8d4]">
              <Camera className="h-5 w-5" />
            </div>
            <span className="mt-2.5 text-[11px] font-semibold text-[#7c6660]">
              Sua foto aqui
            </span>
            <span className="mt-0.5 text-[10px] text-[#a08881]">
              {format.sizeLabel}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Polaroid border: Caption+Emoji OR Calendar */}
      <div
        style={{
          position: 'absolute',
          left: `${(win.xMm / format.widthMm) * 100}%`,
          width: `${(win.widthMm / format.widthMm) * 100}%`,
          top: `${((win.yMm + win.heightMm) / format.heightMm) * 100}%`,
          height: `${(format.padBottomMm / format.heightMm) * 100}%`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {data.templateMode === 'calendar' ? (
          <div className="flex h-full w-full items-center justify-between gap-2 py-1">
            <span
              className="font-handwriting shrink-0 font-bold leading-tight text-[#3a2e2b]"
              style={{
                fontSize: isPrint
                  ? `${monthFontSizeMm.toFixed(2)}mm`
                  : `${Math.max(9, monthFontSizeMm * pxPerMm).toFixed(1)}px`,
              }}
            >
              {RETRO_MONTH_SHORT[data.calendarMonth]} {data.calendarYear}
            </span>

            <div
              className="grid w-[62%] grid-cols-7 items-center text-center leading-none"
              style={{
                rowGap: isPrint ? '0.3mm' : '1px',
                fontSize: isPrint
                  ? `${Math.max(1.7, format.padBottomMm * 0.1).toFixed(2)}mm`
                  : `${Math.max(6, Math.round(format.padBottomMm * 0.1 * pxPerMm))}px`,
              }}
            >
              {RETRO_WEEKDAYS_SHORT.map((lbl, i) => (
                <span
                  key={`h-${i}`}
                  className="font-bold"
                  style={{ color: i === 0 || i === 6 ? '#c45b63' : '#7c6660' }}
                >
                  {lbl}
                </span>
              ))}
              {weeks.flatMap((week, wIdx) =>
                week.map((day, dIdx) => (
                  <span
                    key={`d-${wIdx}-${dIdx}`}
                    className="font-medium tabular-nums"
                    style={{ color: dIdx === 0 || dIdx === 6 ? '#c45b63' : '#3a2e2b' }}
                  >
                    {day ?? ''}
                  </span>
                )),
              )}
            </div>
          </div>
        ) : (
          <p
            className="font-handwriting w-full whitespace-normal break-words text-center font-bold leading-[1.15] text-[#3a2e2b]"
            style={{
              fontSize: isPrint
                ? `${captionFontSizeMm.toFixed(2)}mm`
                : `${Math.max(8, captionFontSizeMm * pxPerMm).toFixed(1)}px`,
              overflowWrap: 'anywhere',
              wordBreak: 'break-word',
              paddingInline: isPrint ? '0.5mm' : '2px',
            }}
          >
            {captionText}
          </p>
        )}
      </div>
    </div>
  );
};
