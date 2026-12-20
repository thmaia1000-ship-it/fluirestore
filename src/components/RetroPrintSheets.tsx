import React from 'react';
import { paginateRetroPhotos, type RetroPhotoItem } from '../lib/retroFormats';
import { RetroCard } from './RetroCard';

export interface RetroPrintSheetsProps {
  photos: readonly RetroPhotoItem[];
  showCutGuide: boolean;
}

export const RetroPrintSheets: React.FC<RetroPrintSheetsProps> = ({
  photos,
  showCutGuide,
}) => {
  const pages = paginateRetroPhotos(photos);

  return (
    <div
      className="print-only print-multipage"
      aria-hidden="true"
      data-testid="print-retro-sheets"
    >
      {pages.map((page) => (
        <div key={`retro-page-${page.pageIndex}`} className="print-a4-page">
          {page.entries.map((entry) => (
            <div
              key={entry.key}
              style={{
                position: 'absolute',
                left: `${entry.rect.xMm}mm`,
                top: `${entry.rect.yMm}mm`,
                width: `${entry.rect.widthMm}mm`,
                height: `${entry.rect.heightMm}mm`,
              }}
            >
              <RetroCard
                data={entry.photo}
                mode="print"
                showCutGuide={showCutGuide}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};
