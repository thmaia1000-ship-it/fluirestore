import React from 'react';
import type { SlotPhoto } from '../lib/imageLoader';
import { ALL_SLOT_RECTS } from '../lib/layout';
import { SlotView } from './SlotView';

export interface PrintSheetProps {
  slots: readonly (SlotPhoto | null)[];
  showCutOutline: boolean;
}

export const PrintSheet: React.FC<PrintSheetProps> = ({ slots, showCutOutline }) => {
  return (
    <div className="print-only" aria-hidden="true" data-testid="print-sheet">
      {ALL_SLOT_RECTS.map((rect) => (
        <SlotView
          key={rect.index}
          mode="print"
          rect={rect}
          photo={slots[rect.index]}
          showCutOutline={showCutOutline}
        />
      ))}
    </div>
  );
};
