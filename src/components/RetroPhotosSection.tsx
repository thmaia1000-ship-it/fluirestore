import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Plus,
  Printer,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { clampTransform, DEFAULT_CROP_TRANSFORM } from '../lib/cropMath';
import { isAcceptedImageFile, loadSlotPhotoFromFile } from '../lib/imageLoader';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from '../lib/layout';
import {
  calculateRetroSummary,
  DEFAULT_RETRO_CAPTION,
  DEFAULT_RETRO_EMOJI,
  getRetroPhotoWindowMm,
  paginateRetroPhotos,
  RETRO_BORDER_COLORS,
  RETRO_CAPTION_MAX_LENGTH,
  RETRO_FORMAT_MAP,
  RETRO_FORMATS,
  RETRO_MONTH_NAMES,
  RETRO_QUICK_EMOJIS,
  RETRO_YEARS,
  type RetroBorderColorId,
  type RetroFormatId,
  type RetroPhotoItem,
  type RetroTemplateMode,
} from '../lib/retroFormats';
import { downloadRetroSheetsPdf } from '../lib/retroPdfExport';
import { RetroCard } from './RetroCard';
import { RetroCustomizeModal } from './RetroCustomizeModal';

export interface RetroPhotosSectionProps {
  photos: RetroPhotoItem[];
  showCutGuide: boolean;
  onChangePhotos: React.Dispatch<React.SetStateAction<RetroPhotoItem[]>>;
  onChangeShowCutGuide: (next: boolean) => void;
}

const ACCEPTED_INPUT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export const RetroPhotosSection: React.FC<RetroPhotosSectionProps> = ({
  photos,
  showCutGuide,
  onChangePhotos,
  onChangeShowCutGuide,
}) => {
  // Style template state (used for live preview before upload and defaults for new photos)
  const [templateMode, setTemplateMode] = useState<RetroTemplateMode>('caption');
  const [caption, setCaption] = useState<string>(DEFAULT_RETRO_CAPTION);
  const [emoji, setEmoji] = useState<string>(DEFAULT_RETRO_EMOJI);
  const [calendarMonth, setCalendarMonth] = useState<number>(0); // Janeiro
  const [calendarYear, setCalendarYear] = useState<number>(2027);
  const [borderColor, setBorderColor] = useState<RetroBorderColorId>('none');
  const [formatId, setFormatId] = useState<RetroFormatId>('quadrado-retro');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [sheetPreviewOpen, setSheetPreviewOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPhoto = useMemo(
    () => photos.find((p) => p.id === selectedId) ?? photos[0] ?? null,
    [photos, selectedId],
  );

  const activeFormatId = selectedPhoto ? selectedPhoto.formatId : formatId;
  const activeFormatIndex = RETRO_FORMATS.findIndex((f) => f.id === activeFormatId);
  const activeFormat = RETRO_FORMATS[Math.max(0, activeFormatIndex)];

  const summary = useMemo(() => calculateRetroSummary(photos), [photos]);
  const paginatedSheets = useMemo(() => paginateRetroPhotos(photos), [photos]);

  const updateSelectedPhoto = (patch: Partial<RetroPhotoItem>) => {
    if (!selectedPhoto) return;
    onChangePhotos((prev) =>
      prev.map((item) => (item.id === selectedPhoto.id ? { ...item, ...patch } : item)),
    );
  };

  const applyTemplateToSelectedOrDefault = (
    patch: Partial<{
      templateMode: RetroTemplateMode;
      caption: string;
      emoji: string;
      calendarMonth: number;
      calendarYear: number;
      borderColor: RetroBorderColorId;
      formatId: RetroFormatId;
    }>,
  ) => {
    if (patch.templateMode !== undefined) setTemplateMode(patch.templateMode);
    if (patch.caption !== undefined) setCaption(patch.caption);
    if (patch.emoji !== undefined) setEmoji(patch.emoji);
    if (patch.calendarMonth !== undefined) setCalendarMonth(patch.calendarMonth);
    if (patch.calendarYear !== undefined) setCalendarYear(patch.calendarYear);
    if (patch.borderColor !== undefined) setBorderColor(patch.borderColor);
    if (patch.formatId !== undefined) setFormatId(patch.formatId);

    if (selectedPhoto) {
      const nextFormatId = patch.formatId ?? selectedPhoto.formatId;
      const nextWin = getRetroPhotoWindowMm(RETRO_FORMAT_MAP[nextFormatId]);
      const nextTransform = patch.formatId
        ? clampTransform(
            selectedPhoto.naturalWidth,
            selectedPhoto.naturalHeight,
            nextWin.widthMm,
            nextWin.heightMm,
            selectedPhoto.transform,
          )
        : selectedPhoto.transform;

      updateSelectedPhoto({
        ...patch,
        transform: nextTransform,
      });
    }
  };

  const cycleFormat = (delta: number) => {
    const nextIdx =
      (activeFormatIndex + delta + RETRO_FORMATS.length) % RETRO_FORMATS.length;
    applyTemplateToSelectedOrDefault({ formatId: RETRO_FORMATS[nextIdx].id });
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const allFiles = Array.from(fileList);
    if (allFiles.length === 0) return;

    const validFiles = allFiles.filter(isAcceptedImageFile);
    const invalidCount = allFiles.length - validFiles.length;

    const loaded = await Promise.all(
      validFiles.map(async (file) => {
        try {
          const base = await loadSlotPhotoFromFile(file);
          const item: RetroPhotoItem = {
            ...base,
            transform: { ...DEFAULT_CROP_TRANSFORM },
            formatId: activeFormatId,
            templateMode,
            caption,
            emoji,
            calendarMonth,
            calendarYear,
            borderColor,
            filter: 'original',
            copies: 1,
          };
          return item;
        } catch {
          return null;
        }
      }),
    );

    const added = loaded.filter((p): p is RetroPhotoItem => p !== null);
    if (added.length > 0) {
      onChangePhotos((prev) => [...prev, ...added]);
      setSelectedId(added[added.length - 1].id);
      setNotice(
        invalidCount > 0
          ? `${added.length} foto(s) adicionada(s). ${invalidCount} arquivo(s) ignorado(s) (use JPG, PNG ou WebP).`
          : null,
      );
    } else if (invalidCount > 0) {
      setNotice('Use apenas arquivos de imagem JPG, PNG ou WebP.');
    }
  };

  const handleRemoveSelected = () => {
    if (!selectedPhoto) return;
    URL.revokeObjectURL(selectedPhoto.objectUrl);
    onChangePhotos((prev) => {
      const next = prev.filter((item) => item.id !== selectedPhoto.id);
      setSelectedId(next[0]?.id ?? null);
      return next;
    });
  };

  const handleApplyFormatToAll = () => {
    const targetWin = getRetroPhotoWindowMm(activeFormat);
    onChangePhotos((prev) =>
      prev.map((item) => ({
        ...item,
        formatId: activeFormatId,
        transform: clampTransform(
          item.naturalWidth,
          item.naturalHeight,
          targetWin.widthMm,
          targetWin.heightMm,
          item.transform,
        ),
      })),
    );
    setNotice(`Formato "${activeFormat.name}" aplicado em todas as fotos.`);
  };

  const handleDownloadPdf = async () => {
    if (photos.length === 0) return;
    setIsExporting(true);
    try {
      await downloadRetroSheetsPdf(photos, { showCutGuide });
      setNotice('PDF A4 de Fotinhas Retrô gerado com sucesso no navegador!');
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o PDF das fotinhas.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const previewData = selectedPhoto ?? {
    objectUrl: null,
    formatId: activeFormatId,
    templateMode,
    caption,
    emoji,
    calendarMonth,
    calendarYear,
    borderColor,
    filter: 'original' as const,
  };

  return (
    <div className="space-y-6 pb-24">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_INPUT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Hero header */}
      <section className="flex flex-col justify-between gap-2 px-1 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b0896b]">
            Pequenos momentos. Grandes lembranças.
          </p>
          <h2 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#3a2e2b] sm:text-4xl">
            Sua próxima <span className="text-[#b86b77]">fotinha</span> favorita.
          </h2>
        </div>
        <p className="text-xs font-medium text-[#7e9a8b]">
          Fotos · calendários · carinho
        </p>
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#d2e2d8] bg-[#f2f8f4] px-4 py-2.5 text-xs font-medium text-[#3d644f]"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main 2-column studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
        {/* Left panel: O que vamos criar? */}
        <section className="space-y-5 rounded-3xl border border-[#ebe0d7] bg-white p-5 shadow-xs sm:p-6">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#3a2e2b]">
              O que vamos criar?
            </h3>
            <p className="mt-0.5 text-xs text-[#7c6660]">
              Escolha o estilo da borda inferior e a cor de destaque.
            </p>
          </div>

          {/* Template selector */}
          <div
            role="group"
            aria-label="Modelo da fotinha"
            className="grid grid-cols-2 gap-2"
          >
            <button
              type="button"
              onClick={() =>
                applyTemplateToSelectedOrDefault({ templateMode: 'caption' })
              }
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                (selectedPhoto?.templateMode ?? templateMode) === 'caption'
                  ? 'border-[#b86b77] bg-[#fbf0ee] text-[#a55966] ring-1 ring-[#b86b77]/25'
                  : 'border-[#e4d7ce] bg-[#fcfaf8] text-[#6c554f] hover:bg-[#f4ece6]'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Legenda + emoji
            </button>
            <button
              type="button"
              onClick={() =>
                applyTemplateToSelectedOrDefault({ templateMode: 'calendar' })
              }
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                (selectedPhoto?.templateMode ?? templateMode) === 'calendar'
                  ? 'border-[#b86b77] bg-[#fbf0ee] text-[#a55966] ring-1 ring-[#b86b77]/25'
                  : 'border-[#e4d7ce] bg-[#fcfaf8] text-[#6c554f] hover:bg-[#f4ece6]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendário
            </button>
          </div>

          {/* Caption + quick emojis OR Calendar selects */}
          {(selectedPhoto?.templateMode ?? templateMode) === 'caption' ? (
            <div className="space-y-3 rounded-2xl border border-[#f2e9e2] bg-[#fcfaf8] p-4">
              <div>
                <label
                  htmlFor="retro-quick-caption"
                  className="mb-1.5 block text-xs font-semibold text-[#523f3a]"
                >
                  Um detalhe que é só seu
                </label>
                <input
                  id="retro-quick-caption"
                  type="text"
                  maxLength={RETRO_CAPTION_MAX_LENGTH}
                  value={selectedPhoto?.caption ?? caption}
                  onChange={(e) =>
                    applyTemplateToSelectedOrDefault({ caption: e.target.value })
                  }
                  placeholder="Colecionando momentos"
                  className="w-full rounded-xl border border-[#e4d7ce] bg-white px-3 py-2 text-sm text-[#3a2e2b] outline-none transition focus:border-[#b86b77]"
                />
                <div className="mt-1 flex justify-end text-[10px] text-[#8f756d]">
                  {(selectedPhoto?.caption ?? caption).length}/
                  {RETRO_CAPTION_MAX_LENGTH}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {RETRO_QUICK_EMOJIS.map((em, idx) => {
                  const active = (selectedPhoto?.emoji ?? emoji) === em;
                  return (
                    <button
                      key={`quick-em-${idx}`}
                      type="button"
                      aria-label={em ? `Emoji ${em}` : 'Sem emoji no exemplo'}
                      onClick={() => applyTemplateToSelectedOrDefault({ emoji: em })}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border text-base transition ${
                        active
                          ? 'border-[#b86b77] bg-[#fbf0ee] ring-1 ring-[#b86b77]/35'
                          : 'border-[#e4d7ce] bg-white hover:bg-[#f4ece6]'
                      }`}
                    >
                      {em || <span className="text-xs font-bold text-[#8f756d]">×</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#f2e9e2] bg-[#fcfaf8] p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#523f3a]">
                  Mês
                </label>
                <select
                  value={selectedPhoto?.calendarMonth ?? calendarMonth}
                  onChange={(e) =>
                    applyTemplateToSelectedOrDefault({
                      calendarMonth: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-white px-3 py-2 text-xs font-medium text-[#3a2e2b] outline-none focus:border-[#b86b77]"
                >
                  {RETRO_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#523f3a]">
                  Ano
                </label>
                <select
                  value={selectedPhoto?.calendarYear ?? calendarYear}
                  onChange={(e) =>
                    applyTemplateToSelectedOrDefault({
                      calendarYear: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#e4d7ce] bg-white px-3 py-2 text-xs font-medium text-[#3a2e2b] outline-none focus:border-[#b86b77]"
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

          {/* Color border selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#523f3a]">
                Toque de cor
              </span>
              <span className="text-[11px] text-[#8f756d]">
                Borda ultrafina · 0,15 mm
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {RETRO_BORDER_COLORS.map((border) => {
                const active = (selectedPhoto?.borderColor ?? borderColor) === border.id;
                return (
                  <button
                    key={border.id}
                    type="button"
                    aria-label={border.label}
                    title={border.label}
                    onClick={() =>
                      applyTemplateToSelectedOrDefault({ borderColor: border.id })
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                      active
                        ? 'scale-110 border-[#3a2e2b] ring-2 ring-[#b86b77]/30'
                        : 'border-[#e4d7ce] hover:scale-105'
                    }`}
                    style={{ backgroundColor: border.hex ?? '#ffffff' }}
                  >
                    {!border.hex && (
                      <span className="text-xs font-bold text-[#8f756d]">×</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#b86b77] px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a35a66]"
          >
            <Upload className="h-4 w-4" />
            {photos.length === 0 ? 'Crie o seu' : 'Adicionar outra foto'}
          </button>

          <p className="rounded-xl bg-[#faf7f4] px-3 py-2 text-[11px] leading-relaxed text-[#7c6660]">
            <strong>Privacidade:</strong> suas fotos ficam só no seu aparelho e nunca
            são enviadas para servidores externos.
          </p>
        </section>

        {/* Right panel: Sua foto em destaque */}
        <section className="overflow-hidden rounded-3xl border border-[#ebe0d7] bg-white shadow-xs">
          <div className="flex flex-col items-center bg-gradient-to-br from-[#eef5f1] via-[#faf7f4] to-[#fbf0ee] px-4 py-7 sm:px-8 sm:py-9">
            <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#6c554f] shadow-2xs ring-1 ring-[#ebe0d7]">
              <Sparkles className="h-3.5 w-3.5 text-[#c78d62]" />
              Sua foto em destaque
            </span>

            {/* Carousel preview */}
            <div className="flex w-full items-center justify-center gap-3 sm:gap-6">
              <button
                type="button"
                aria-label="Formato anterior"
                onClick={() => cycleFormat(-1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e4d7ce] bg-white/90 text-[#5a4540] shadow-xs transition hover:bg-white hover:text-[#b86b77]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  selectedPhoto
                    ? setCustomizeOpen(true)
                    : fileInputRef.current?.click()
                }
                className="group relative transition-transform duration-300 hover:-rotate-1 hover:scale-[1.02]"
                style={{
                  transform: selectedPhoto ? 'rotate(0deg)' : 'rotate(-2deg)',
                }}
                title={
                  selectedPhoto
                    ? 'Toque para personalizar esta foto'
                    : 'Toque para enviar suas fotos'
                }
              >
                <RetroCard
                  data={previewData}
                  widthPx={252}
                  className="shadow-[0_18px_42px_rgba(74,52,46,0.16)]"
                />
              </button>

              <button
                type="button"
                aria-label="Próximo formato"
                onClick={() => cycleFormat(1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e4d7ce] bg-white/90 text-[#5a4540] shadow-xs transition hover:bg-white hover:text-[#b86b77]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Active format pill */}
            <div className="mt-6 text-center">
              <p className="text-xs font-bold text-[#3a2e2b]">
                {activeFormat.name}{' '}
                <span className="font-normal text-[#8f756d]">
                  ({activeFormatIndex + 1} de {RETRO_FORMATS.length})
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#7c6660]">
                {activeFormat.sizeLabel} · até{' '}
                <strong>{activeFormat.perSheet} por A4</strong>
              </p>
            </div>
          </div>

          {/* Studio controls shown after uploading at least one photo */}
          {selectedPhoto && (
            <div className="space-y-4 border-t border-[#ebe0d7] bg-white p-5 sm:p-6">
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#e8cfc9] bg-[#fbf0ee] px-4 py-3 text-xs font-bold text-[#a55966] transition hover:bg-[#f6e3df]"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Toque aqui para ajustar a foto
              </button>

              {/* Thumbnails strip */}
              <div>
                <p className="mb-2 text-[11px] font-semibold text-[#7c6660]">
                  Suas fotos · toque em uma para escolher qual ajustar
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {photos.map((item, idx) => {
                    const active = item.id === selectedPhoto.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Selecionar foto ${idx + 1}`}
                        onClick={() => setSelectedId(item.id)}
                        className={`relative h-14 w-14 overflow-hidden rounded-xl border-2 transition ${
                          active
                            ? 'border-[#b86b77] ring-2 ring-[#b86b77]/25'
                            : 'border-[#e4d7ce] opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={item.objectUrl}
                          alt={`Foto ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-1 top-1 rounded bg-white/90 px-1 text-[9px] font-bold text-[#3a2e2b]">
                          {idx + 1}
                        </span>
                        {item.copies > 1 && (
                          <span className="absolute bottom-1 right-1 rounded bg-[#b86b77] px-1 text-[9px] font-bold text-white">
                            {item.copies}×
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label="Adicionar fotos à impressão"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-dashed border-[#dfd2c8] bg-[#fcfaf8] text-[#b86b77] transition hover:bg-[#fbf0ee]"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Quick zoom slider */}
              <div className="space-y-1.5 rounded-2xl border border-[#f2e9e2] bg-[#fcfaf8] p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#523f3a]">
                  <span>Aproximar foto em destaque</span>
                  <span className="tabular-nums text-[#8f756d]">
                    {selectedPhoto.transform.zoom.toFixed(2).replace('.', ',')}×
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Aproximar foto em destaque"
                  min={1}
                  max={3}
                  step={0.05}
                  value={Math.min(3, Math.max(1, selectedPhoto.transform.zoom))}
                  onChange={(e) => {
                    const win = getRetroPhotoWindowMm(activeFormat);
                    const nextTransform = clampTransform(
                      selectedPhoto.naturalWidth,
                      selectedPhoto.naturalHeight,
                      win.widthMm,
                      win.heightMm,
                      {
                        ...selectedPhoto.transform,
                        zoom: parseFloat(e.target.value),
                      },
                    );
                    updateSelectedPhoto({ transform: nextTransform });
                  }}
                  className="h-2 w-full cursor-pointer accent-[#b86b77]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleApplyFormatToAll}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-semibold text-[#5a4540] transition hover:bg-[#f4ece6]"
                >
                  <Layers className="h-3.5 w-3.5 text-[#7e9a8b]" />
                  Usar este formato em todas as fotos
                </button>
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#edd5d3] bg-[#fdf4f3] px-3 py-2 text-xs font-semibold text-[#a54b47] transition hover:bg-[#fae6e4]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Tirar esta foto
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Fixed bottom summary bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-[#ebe0d7] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8f756d]">
              Resumo da impressão
            </p>
            <p className="text-xs font-semibold text-[#3a2e2b] sm:text-sm">
              {summary.totalCopies}{' '}
              {summary.totalCopies === 1 ? 'fotinha' : 'fotinhas'}{' '}
              <span className="font-normal text-[#7c6660]">
                · {summary.totalSheets}{' '}
                {summary.totalSheets === 1 ? 'folha' : 'folhas'} A4 para imprimir
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={photos.length === 0}
            onClick={() => setSheetPreviewOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#b86b77] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            <Printer className="h-4 w-4" />
            Gerar impressão
          </button>
        </div>
      </div>

      {/* Customize modal */}
      {customizeOpen && selectedPhoto && (
        <RetroCustomizeModal
          photo={selectedPhoto}
          onUpdate={updateSelectedPhoto}
          onClose={() => setCustomizeOpen(false)}
        />
      )}

      {/* Sheet print / PDF preview modal */}
      {sheetPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2e2b]/50 p-3 backdrop-blur-xs sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Folhas A4 para impressão"
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#ebe0d7] bg-[#faf7f4] shadow-2xl">
            <div className="flex flex-col gap-3 border-b border-[#ebe0d7] bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#3a2e2b]">
                  Folhas A4 prontas ({paginatedSheets.length})
                </h3>
                <p className="text-[11px] text-[#7c6660]">
                  Selecione papel A4, tamanho real (100%) e desative cabeçalhos e rodapés. Desmarque ‘Ajustar à página’.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4d7ce] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#5a4540]">
                  <Scissors className="h-3.5 w-3.5 text-[#7e9a8b]" />
                  Linha de corte
                  <input
                    type="checkbox"
                    checked={showCutGuide}
                    onChange={(e) => onChangeShowCutGuide(e.target.checked)}
                    className="ml-1 h-3.5 w-3.5 accent-[#7e9a8b]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9cac0] bg-white px-4 py-2 text-xs font-semibold text-[#443430] transition hover:bg-[#f7f1ec]"
                >
                  <Printer className="h-4 w-4 text-[#7e9a8b]" />
                  Imprimir A4
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7e9a8b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879] disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {isExporting ? 'Gerando PDF...' : 'Baixar PDF A4'}
                </button>

                <button
                  type="button"
                  aria-label="Fechar prévia A4"
                  onClick={() => setSheetPreviewOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6dad0] bg-[#fcfaf8] text-[#6c554f] transition hover:bg-[#f4ece6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-8">
              {paginatedSheets.map((page) => {
                const previewW = 540;
                const scale = previewW / PAGE_WIDTH_MM;
                const previewH = PAGE_HEIGHT_MM * scale;

                return (
                  <div key={`sheet-preview-${page.pageIndex}`} className="flex flex-col items-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#6c554f] ring-1 ring-[#ebe0d7]">
                      Folha {page.pageIndex + 1} de {paginatedSheets.length} ·{' '}
                      {page.format.name} ({page.format.sizeLabel})
                    </span>
                    <div
                      className="relative w-full max-w-[540px] overflow-hidden rounded-lg border border-[#e7ddd4] bg-white shadow-[0_12px_32px_rgba(74,52,46,0.1)]"
                      style={{
                        aspectRatio: `${PAGE_WIDTH_MM} / ${PAGE_HEIGHT_MM}`,
                        maxHeight: `${previewH}px`,
                      }}
                    >
                      {page.entries.map((entry) => (
                        <div
                          key={`pv-${entry.key}`}
                          style={{
                            position: 'absolute',
                            left: `${(entry.rect.xMm / PAGE_WIDTH_MM) * 100}%`,
                            top: `${(entry.rect.yMm / PAGE_HEIGHT_MM) * 100}%`,
                            width: `${(entry.rect.widthMm / PAGE_WIDTH_MM) * 100}%`,
                            height: `${(entry.rect.heightMm / PAGE_HEIGHT_MM) * 100}%`,
                          }}
                        >
                          <RetroCard
                            data={entry.photo}
                            widthPx={entry.rect.widthMm * scale}
                            showCutGuide={showCutGuide}
                            className="h-full! w-full!"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
