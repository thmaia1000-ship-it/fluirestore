import React, { useEffect, useRef, useState } from 'react';
import type { CropTransform } from '../lib/cropMath';
import type { SlotPhoto } from '../lib/imageLoader';
import { ALL_SLOT_RECTS, PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from '../lib/layout';
import { SlotView } from './SlotView';

export interface SheetPreviewProps {
  slots: readonly (SlotPhoto | null)[];
  selectedIndex: number | null;
  swapSourceIndex: number | null;
  showGuide5x5: boolean;
  showCutOutline: boolean;
  onSelectSlot: (index: number) => void;
  onEmptySlotClick: (index: number) => void;
  onDropFiles: (index: number, files: FileList) => void;
  onChangeTransform: (index: number, transform: CropTransform) => void;
}

export const SheetPreview: React.FC<SheetPreviewProps> = ({
  slots,
  selectedIndex,
  swapSourceIndex,
  showGuide5x5,
  showCutOutline,
  onSelectSlot,
  onEmptySlotClick,
  onDropFiles,
  onChangeTransform,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [widthPx, setWidthPx] = useState<number>(540);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setWidthPx(nextWidth);
      }
    };

    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setWidthPx(entry.contentRect.width);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pxPerMm = widthPx / PAGE_WIDTH_MM;
  const heightPx = PAGE_HEIGHT_MM * pxPerMm;

  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div
        ref={containerRef}
        data-testid="sheet-preview-page"
        className="relative w-full overflow-hidden rounded-lg border border-[#e7ddd4] bg-white shadow-[0_14px_40px_rgba(74,52,46,0.08)]"
        style={{
          height: `${heightPx}px`,
        }}
      >
        {ALL_SLOT_RECTS.map((rect) => (
          <SlotView
            key={rect.index}
            mode="editor"
            rect={rect}
            photo={slots[rect.index]}
            pxPerMm={pxPerMm}
            isSelected={selectedIndex === rect.index}
            isSwapSource={swapSourceIndex === rect.index}
            isSwapMode={swapSourceIndex !== null}
            showGuide5x5={showGuide5x5}
            showCutOutline={showCutOutline}
            onSelectSlot={onSelectSlot}
            onEmptySlotClick={onEmptySlotClick}
            onDropFiles={onDropFiles}
            onChangeTransform={onChangeTransform}
          />
        ))}
      </div>
    </div>
  );
};
