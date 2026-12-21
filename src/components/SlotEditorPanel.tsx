import {
  ArrowLeftRight,
  CopyPlus,
  ImageUp,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import React from 'react';
import {
  CONTAIN_MAX_ZOOM,
  CONTAIN_MIN_ZOOM,
  type CropTransform,
} from '../lib/cropMath';
import type { SlotPhoto } from '../lib/imageLoader';
import { BOTTOM_STRIP_MAX_LENGTH } from '../lib/layout';

export interface SlotEditorPanelProps {
  selectedIndex: number | null;
  photo: SlotPhoto | null;
  hasEmptySlots: boolean;
  isSwapActive: boolean;
  onChangeTransform: (index: number, transform: CropTransform) => void;
  onChangeStrip: (
    index: number,
    patch: { stripEnabled?: boolean; stripText?: string },
  ) => void;
  onResetTransform: (index: number) => void;
  onReplacePhoto: (index: number) => void;
  onDuplicatePhoto: (index: number) => void;
  onToggleSwap: (index: number) => void;
  onRemovePhoto: (index: number) => void;
}

function normalizeRotation(deg: number): number {
  let next = ((deg + 180) % 360 + 360) % 360 - 180;
  if (next === -180) next = 180;
  return Number(next.toFixed(1));
}

export const SlotEditorPanel: React.FC<SlotEditorPanelProps> = ({
  selectedIndex,
  photo,
  hasEmptySlots,
  isSwapActive,
  onChangeTransform,
  onChangeStrip,
  onResetTransform,
  onReplacePhoto,
  onDuplicatePhoto,
  onToggleSwap,
  onRemovePhoto,
}) => {
  if (selectedIndex === null || !photo) {
    return (
      <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f7ecea] text-[#b86b77]">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#3a2e2b]">
              Edição individual do molde
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#7c6660]">
              Clique em um molde preenchido na folha A4 para ajustar zoom, rotação,
              enquadramento, duplicar ou trocar de posição.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const { zoom, rotation } = photo.transform;

  const setZoom = (nextZoom: number) => {
    onChangeTransform(selectedIndex, {
      ...photo.transform,
      zoom: Math.min(
        CONTAIN_MAX_ZOOM,
        Math.max(CONTAIN_MIN_ZOOM, Number(nextZoom.toFixed(2))),
      ),
    });
  };

  const setRotation = (nextRotation: number) => {
    onChangeTransform(selectedIndex, {
      ...photo.transform,
      rotation: normalizeRotation(nextRotation),
    });
  };

  return (
    <section
      className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs"
      aria-label={`Controles do molde ${selectedIndex + 1}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#f2e9e2] pb-3">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#f7ecea] px-2.5 py-0.5 text-xs font-semibold text-[#a55966]">
            Molde #{selectedIndex + 1}
          </span>
          <p className="mt-1 max-w-[220px] truncate text-xs text-[#7c6660]" title={photo.fileName}>
            {photo.fileName} · {photo.naturalWidth}×{photo.naturalHeight} px
          </p>
        </div>
        <button
          type="button"
          onClick={() => onResetTransform(selectedIndex)}
          className="rounded-lg border border-[#e6dad0] bg-[#fcfaf8] px-2.5 py-1.5 text-xs font-medium text-[#6c554f] transition hover:bg-[#f4ece6]"
        >
          Centralizar
        </button>
      </div>

      {/* Zoom control */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-[#523f3a]">
          <span>Zoom</span>
          <span className="tabular-nums text-[#8f756d]">{Math.round(zoom * 100)}%</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Diminuir zoom"
            onClick={() => setZoom(zoom - 0.15)}
            disabled={zoom <= CONTAIN_MIN_ZOOM}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e6dad0] bg-[#fcfaf8] text-[#5c4842] transition hover:bg-[#f4ece6] disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            aria-label="Controle de zoom"
            min={CONTAIN_MIN_ZOOM}
            max={CONTAIN_MAX_ZOOM}
            step={0.02}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="h-2 flex-1 cursor-pointer accent-[#b86b77]"
          />
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => setZoom(zoom + 0.15)}
            disabled={zoom >= CONTAIN_MAX_ZOOM}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e6dad0] bg-[#fcfaf8] text-[#5c4842] transition hover:bg-[#f4ece6] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Rotation control */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-[#523f3a]">
          <span>Girar imagem</span>
          <span className="tabular-nums text-[#8f756d]">{Math.round(rotation)}°</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Girar 90 graus à esquerda"
            onClick={() => setRotation(rotation - 90)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6dad0] bg-[#fcfaf8] px-2.5 text-xs font-medium text-[#5c4842] transition hover:bg-[#f4ece6]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            -90°
          </button>
          <input
            type="range"
            aria-label="Controle de rotação"
            min={-180}
            max={180}
            step={1}
            value={rotation}
            onChange={(e) => setRotation(parseFloat(e.target.value))}
            className="h-2 flex-1 cursor-pointer accent-[#b86b77]"
          />
          <button
            type="button"
            aria-label="Girar 90 graus à direita"
            onClick={() => setRotation(rotation + 90)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6dad0] bg-[#fcfaf8] px-2.5 text-xs font-medium text-[#5c4842] transition hover:bg-[#f4ece6]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            +90°
          </button>
        </div>
      </div>

      <p className="mt-3 rounded-lg bg-[#faf6f2] px-3 py-2 text-[11px] text-[#7c6660]">
        Dica: arraste a foto no molde para reposicionar e use a roda do mouse,
        pinça ou os botões − / + no próprio quadro para ajustar o zoom.
      </p>

      {/* Bottom black strip (tarja) control */}
      <div className="mt-4 space-y-2.5 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3">
        <label className="flex cursor-pointer items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#42332f]">
            <Type className="h-3.5 w-3.5 text-[#3a2e2b]" />
            Tarja inferior (texto preto)
          </span>
          <input
            type="checkbox"
            checked={Boolean(photo.stripEnabled)}
            onChange={(e) =>
              onChangeStrip(selectedIndex, { stripEnabled: e.target.checked })
            }
            className="h-4 w-4 cursor-pointer accent-[#3a2e2b]"
          />
        </label>

        {photo.stripEnabled && (
          <div className="space-y-1.5">
            <div className="relative flex items-center">
              <input
                type="text"
                maxLength={BOTTOM_STRIP_MAX_LENGTH}
                value={photo.stripText ?? ''}
                onChange={(e) =>
                  onChangeStrip(selectedIndex, { stripText: e.target.value })
                }
                placeholder="Ex.: @fluirestore · 20/12/2026"
                aria-label={`Texto da tarja do molde ${selectedIndex + 1}`}
                className="w-full rounded-lg border border-[#e4d7ce] bg-white py-1.5 pl-2.5 pr-7 text-xs text-[#3a2e2b] outline-none focus:border-[#3a2e2b]"
              />
              {(photo.stripText ?? '').length > 0 && (
                <button
                  type="button"
                  aria-label="Limpar texto da tarja"
                  onClick={() => onChangeStrip(selectedIndex, { stripText: '' })}
                  className="absolute right-1.5 rounded p-0.5 text-[#8f756d] transition hover:bg-[#f3e9e3] hover:text-[#3a2e2b]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#8f756d]">
              <span>Fundo branco fora da área 5 × 5 cm</span>
              <span className="tabular-nums">
                {(photo.stripText ?? '').length}/{BOTTOM_STRIP_MAX_LENGTH}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Slot actions */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onReplacePhoto(selectedIndex)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#4d3b37] transition hover:bg-[#f4ece6]"
        >
          <ImageUp className="h-3.5 w-3.5 text-[#b86b77]" />
          Substituir
        </button>
        <button
          type="button"
          onClick={() => onDuplicatePhoto(selectedIndex)}
          disabled={!hasEmptySlots}
          title={
            hasEmptySlots
              ? 'Copiar foto e enquadramento para o próximo espaço vazio'
              : 'Não há espaços vazios na folha'
          }
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#4d3b37] transition hover:bg-[#f4ece6] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <CopyPlus className="h-3.5 w-3.5 text-[#7e9a8b]" />
          Duplicar
        </button>
        <button
          type="button"
          onClick={() => onToggleSwap(selectedIndex)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            isSwapActive
              ? 'border-[#d6a35c] bg-[#fdf5e8] text-[#945e16]'
              : 'border-[#e4d7ce] bg-[#fcfaf8] text-[#4d3b37] hover:bg-[#f4ece6]'
          }`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          {isSwapActive ? 'Cancelar troca' : 'Trocar posição'}
        </button>
        <button
          type="button"
          onClick={() => onRemovePhoto(selectedIndex)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#edd5d3] bg-[#fdf4f3] px-3 py-2 text-xs font-semibold text-[#a54b47] transition hover:bg-[#fae6e4]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remover
        </button>
      </div>
    </section>
  );
};
