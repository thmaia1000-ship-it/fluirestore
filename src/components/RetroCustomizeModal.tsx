import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import React from 'react';
import { clampTransform, DEFAULT_CROP_TRANSFORM, type CropTransform } from '../lib/cropMath';
import {
  getRetroPhotoWindowMm,
  RETRO_BORDER_COLORS,
  RETRO_CAPTION_MAX_LENGTH,
  RETRO_FILTERS,
  RETRO_FORMAT_MAP,
  RETRO_FORMATS,
  RETRO_MODAL_EMOJIS,
  RETRO_MONTH_NAMES,
  RETRO_YEARS,
  type RetroFormatId,
  type RetroPhotoItem,
} from '../lib/retroFormats';
import { RetroCard } from './RetroCard';

export interface RetroCustomizeModalProps {
  photo: RetroPhotoItem;
  onUpdate: (patch: Partial<RetroPhotoItem>) => void;
  onClose: () => void;
}

export const RetroCustomizeModal: React.FC<RetroCustomizeModalProps> = ({
  photo,
  onUpdate,
  onClose,
}) => {
  const format = RETRO_FORMAT_MAP[photo.formatId];
  const win = getRetroPhotoWindowMm(format);

  const handleChangeTransform = (nextRaw: CropTransform) => {
    const clamped = clampTransform(
      photo.naturalWidth,
      photo.naturalHeight,
      win.widthMm,
      win.heightMm,
      nextRaw,
    );
    onUpdate({ transform: clamped });
  };

  const handleChangeFormat = (nextFormatId: RetroFormatId) => {
    const nextWin = getRetroPhotoWindowMm(RETRO_FORMAT_MAP[nextFormatId]);
    const clamped = clampTransform(
      photo.naturalWidth,
      photo.naturalHeight,
      nextWin.widthMm,
      nextWin.heightMm,
      photo.transform,
    );
    onUpdate({ formatId: nextFormatId, transform: clamped });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/45 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Personalizar fotinha"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#ebe0d7] bg-[#faf7f4] shadow-[0_24px_70px_rgba(58,46,43,0.25)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ebe0d7] bg-white px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#3a2e2b]">
              Personalizar
            </h2>
            <p className="text-[11px] text-[#7c6660]">
              {photo.fileName} · Arraste a foto para enquadrar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar edição"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6dad0] bg-[#fcfaf8] text-[#6c554f] transition hover:bg-[#f4ece6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[310px_minmax(0,1fr)]">
          {/* Interactive preview column */}
          <div className="flex flex-col items-center gap-4">
            <div className="flex w-full items-center justify-center rounded-2xl border border-[#ebe0d7] bg-[#f1f6f3] p-5 shadow-inner">
              <RetroCard
                data={photo}
                widthPx={235}
                interactivePan
                onChangeTransform={handleChangeTransform}
                className="shadow-[0_14px_30px_rgba(74,52,46,0.16)]"
              />
            </div>

            <div className="w-full space-y-2 rounded-2xl border border-[#ebe0d7] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#523f3a]">
                <span>Aproximar foto</span>
                <span className="tabular-nums text-[#8f756d]">
                  {photo.transform.zoom.toFixed(2).replace('.', ',')}×
                </span>
              </div>
              <input
                type="range"
                aria-label="Aproximar foto"
                min={1}
                max={3}
                step={0.05}
                value={Math.min(3, Math.max(1, photo.transform.zoom))}
                onChange={(e) =>
                  handleChangeTransform({
                    ...photo.transform,
                    zoom: parseFloat(e.target.value),
                  })
                }
                className="h-2 w-full cursor-pointer accent-[#b86b77]"
              />
              <button
                type="button"
                onClick={() => handleChangeTransform({ ...DEFAULT_CROP_TRANSFORM })}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Voltar ao enquadramento inicial
              </button>
            </div>
          </div>

          {/* Controls column */}
          <div className="space-y-4">
            {/* Caption / Calendar */}
            <section className="rounded-2xl border border-[#ebe0d7] bg-white p-4">
              <label className="mb-1.5 block text-xs font-semibold text-[#523f3a]">
                Legenda
              </label>
              <input
                type="text"
                maxLength={RETRO_CAPTION_MAX_LENGTH}
                value={photo.caption}
                disabled={photo.templateMode === 'calendar'}
                onChange={(e) => onUpdate({ caption: e.target.value })}
                placeholder="Ex: Verão 2026"
                className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-sm text-[#3a2e2b] outline-none transition focus:border-[#b86b77] focus:bg-white disabled:opacity-50"
              />
              <div className="mt-1 flex justify-end text-[10px] text-[#8f756d]">
                {photo.caption.length}/{RETRO_CAPTION_MAX_LENGTH}
              </div>

              <div className="mt-2">
                <p className="mb-2 text-xs font-semibold text-[#523f3a]">
                  Emoji na borda (opcional)
                </p>
                <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
                  {RETRO_MODAL_EMOJIS.map((em, idx) => {
                    const active = photo.emoji === em;
                    return (
                      <button
                        key={`modal-em-${idx}`}
                        type="button"
                        disabled={photo.templateMode === 'calendar'}
                        onClick={() => onUpdate({ emoji: em })}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition disabled:opacity-40 ${
                          active
                            ? 'border-[#b86b77] bg-[#fbf0ee] ring-1 ring-[#b86b77]/40'
                            : 'border-[#e6dad0] bg-[#fcfaf8] hover:bg-[#f4ece6]'
                        }`}
                        title={em || 'Sem emoji'}
                      >
                        {em || <span className="text-[10px] text-[#8f756d]">sem</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] px-3 py-2.5 text-xs font-semibold text-[#4f3e39]">
                <input
                  type="checkbox"
                  checked={photo.templateMode === 'calendar'}
                  onChange={(e) =>
                    onUpdate({
                      templateMode: e.target.checked ? 'calendar' : 'caption',
                    })
                  }
                  className="h-4 w-4 accent-[#b86b77]"
                />
                Usar calendário na borda de baixo
              </label>

              {photo.templateMode === 'calendar' && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#7c6660]">
                      Mês
                    </label>
                    <select
                      value={photo.calendarMonth}
                      onChange={(e) =>
                        onUpdate({ calendarMonth: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#3a2e2b] outline-none focus:border-[#b86b77]"
                    >
                      {RETRO_MONTH_NAMES.map((name, idx) => (
                        <option key={name} value={idx}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#7c6660]">
                      Ano
                    </label>
                    <select
                      value={photo.calendarYear}
                      onChange={(e) =>
                        onUpdate({ calendarYear: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#3a2e2b] outline-none focus:border-[#b86b77]"
                    >
                      {RETRO_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </section>

            {/* Style: Border color, Format, Filter, Copies */}
            <section className="space-y-4 rounded-2xl border border-[#ebe0d7] bg-white p-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[#523f3a]">
                  Borda fina colorida (opcional)
                </p>
                <div className="flex flex-wrap gap-2">
                  {RETRO_BORDER_COLORS.map((border) => {
                    const active = photo.borderColor === border.id;
                    return (
                      <button
                        key={border.id}
                        type="button"
                        title={border.label}
                        onClick={() => onUpdate({ borderColor: border.id })}
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                          active
                            ? 'scale-105 border-[#3a2e2b] ring-2 ring-[#b86b77]/35'
                            : 'border-[#e4d7ce] hover:scale-105'
                        }`}
                        style={{
                          backgroundColor: border.hex ?? '#ffffff',
                        }}
                      >
                        {!border.hex && (
                          <span className="text-xs font-bold text-[#8f756d]">×</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#523f3a]">
                    Formato
                  </label>
                  <select
                    value={photo.formatId}
                    onChange={(e) =>
                      handleChangeFormat(e.target.value as RetroFormatId)
                    }
                    className="w-full rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#3a2e2b] outline-none focus:border-[#b86b77]"
                  >
                    {RETRO_FORMATS.map((f, idx) => (
                      <option key={f.id} value={f.id}>
                        {idx + 1}. {f.name} ({f.sizeLabel} · até {f.perSheet}/A4)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-[#523f3a]">
                    Cópias
                  </p>
                  <div className="inline-flex h-[34px] items-center gap-2 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-1.5">
                    <button
                      type="button"
                      aria-label="Diminuir cópias"
                      disabled={photo.copies <= 1}
                      onClick={() =>
                        onUpdate({ copies: Math.max(1, photo.copies - 1) })
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-[#5a4540] ring-1 ring-[#e4d7ce] disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[24px] text-center text-sm font-bold tabular-nums text-[#3a2e2b]">
                      {photo.copies}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar cópias"
                      onClick={() => onUpdate({ copies: photo.copies + 1 })}
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-[#5a4540] ring-1 ring-[#e4d7ce]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[#523f3a]">Filtro</p>
                <div className="grid grid-cols-4 gap-2">
                  {RETRO_FILTERS.map((flt) => {
                    const active = photo.filter === flt.id;
                    return (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => onUpdate({ filter: flt.id })}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? 'border-[#b86b77] bg-[#fbf0ee] text-[#a55966]'
                            : 'border-[#e4d7ce] bg-[#fcfaf8] text-[#5a4540] hover:bg-[#f4ece6]'
                        }`}
                      >
                        {flt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#ebe0d7] bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#b86b77] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
          >
            Pronto
          </button>
        </div>
      </div>
    </div>
  );
};
