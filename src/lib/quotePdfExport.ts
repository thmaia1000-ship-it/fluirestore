import { jsPDF } from 'jspdf';
import defaultFluireLogo from '../assets/fluire-logo.png';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from './layout';
import {
  calculateItemSubtotal,
  calculateQuoteTotals,
  formatCurrencyBRL,
  formatDateBR,
  QUOTE_STATUS_META,
  type Quote,
} from './quotes';

export interface QuotePdfOptions {
  customLogoDataUrl?: string | null;
  compress?: boolean;
}

const LOGO_BRONZE_DARK: [number, number, number] = [158, 112, 82]; // #9e7052
const LOGO_BRONZE_GOLD: [number, number, number] = [199, 141, 98]; // #c78d62
const LOGO_BRONZE_MUTED: [number, number, number] = [176, 137, 107]; // #b0896b
const BRAND_MAUVE: [number, number, number] = [184, 107, 119]; // #b86b77
const BRAND_SAGE: [number, number, number] = [126, 154, 139]; // #7e9a8b
const BRAND_BLUSH: [number, number, number] = [251, 240, 238]; // #fbf0ee
const BRAND_CREAM: [number, number, number] = [250, 247, 244]; // #faf7f4
const BRAND_BORDER: [number, number, number] = [235, 224, 215]; // #ebe0d7
const TEXT_DARK: [number, number, number] = [58, 46, 43]; // #3a2e2b
const TEXT_MUTED: [number, number, number] = [124, 102, 96]; // #7c6660

function drawDefaultBrandMark(doc: jsPDF, x: number, y: number, size: number): void {
  doc.setFillColor(...BRAND_BLUSH);
  doc.setDrawColor(232, 207, 201);
  doc.setLineWidth(0.45);
  doc.roundedRect(x, y, size, size, 4, 4, 'FD');

  doc.setDrawColor(...BRAND_MAUVE);
  doc.setLineWidth(0.28);
  doc.circle(x + size / 2, y + size / 2, size * 0.36, 'S');

  // Small botanical leaf dot in sage
  doc.setFillColor(...BRAND_SAGE);
  doc.circle(x + size * 0.78, y + size * 0.24, 1.35, 'F');
  doc.circle(x + size * 0.23, y + size * 0.78, 1.0, 'F');

  doc.setTextColor(...BRAND_MAUVE);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('F', x + size / 2, y + size * 0.66, { align: 'center' });
}

function getImageFormatFromDataUrl(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function loadLogoImage(
  src: string,
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      if (src.startsWith('data:image/')) {
        resolve({ dataUrl: src, width, height });
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width, height });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Falha ao carregar logo Fluire.'));
    img.src = src;
  });
}

async function drawHeaderLogo(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  customLogoDataUrl?: string | null,
): Promise<void> {
  const logoSrc = customLogoDataUrl ?? defaultFluireLogo;
  if (logoSrc && typeof Image !== 'undefined') {
    try {
      const loaded = await loadLogoImage(logoSrc);
      const scale = Math.min(size / loaded.width, size / loaded.height);
      const drawW = loaded.width * scale;
      const drawH = loaded.height * scale;
      const drawX = x + (size - drawW) / 2;
      const drawY = y + (size - drawH) / 2;
      doc.addImage(
        loaded.dataUrl,
        getImageFormatFromDataUrl(loaded.dataUrl),
        drawX,
        drawY,
        drawW,
        drawH,
      );
      return;
    } catch {
      // Fallback to vector monogram if image cannot be decoded
    }
  }

  drawDefaultBrandMark(doc, x, y, size);
}

/**
 * Generates a personalized A4 portrait PDF quote with FluireStore colors and logo.
 */
export async function generateQuotePdf(
  quote: Quote,
  options: QuotePdfOptions = {},
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [PAGE_WIDTH_MM, PAGE_HEIGHT_MM],
    compress: options.compress ?? true,
  });

  const marginX = 16;
  const contentW = PAGE_WIDTH_MM - marginX * 2;
  const footerReservedY = 276;

  // Soft pastel top decorative bar (two-tone mauve + sage)
  doc.setFillColor(...BRAND_MAUVE);
  doc.rect(0, 0, PAGE_WIDTH_MM * 0.72, 6, 'F');
  doc.setFillColor(...BRAND_SAGE);
  doc.rect(PAGE_WIDTH_MM * 0.72, 0, PAGE_WIDTH_MM * 0.28, 6, 'F');

  // Subtle cream header backdrop
  doc.setFillColor(...BRAND_CREAM);
  doc.rect(0, 6, PAGE_WIDTH_MM, 40, 'F');
  doc.setDrawColor(...BRAND_BORDER);
  doc.setLineWidth(0.35);
  doc.line(0, 46, PAGE_WIDTH_MM, 46);

  // Brand logo + wordmark
  await drawHeaderLogo(doc, marginX, 12, 28, options.customLogoDataUrl);

  doc.setFont('times', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(...LOGO_BRONZE_DARK);
  doc.text('Fluire', marginX + 32, 25);
  const fluireWidth = doc.getTextWidth('Fluire');
  doc.setTextColor(...LOGO_BRONZE_GOLD);
  doc.text('Store', marginX + 32 + fluireWidth, 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...LOGO_BRONZE_MUTED);
  doc.text('PAPELARIA PERSONALIZADA', marginX + 32, 30.5);

  // Quote meta block (right aligned)
  const rightX = PAGE_WIDTH_MM - marginX;
  const statusMeta = QUOTE_STATUS_META[quote.status];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...TEXT_DARK);
  doc.text(`ORÇAMENTO #${quote.number}`, rightX, 19, { align: 'right' });

  // Status badge pill
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const badgeText = statusMeta.label.toUpperCase();
  const badgeW = Math.max(24, doc.getTextWidth(badgeText) + 8);
  const badgeX = rightX - badgeW;
  doc.setFillColor(...statusMeta.pdfBg);
  doc.roundedRect(badgeX, 22, badgeW, 5.8, 2.8, 2.8, 'F');
  doc.setTextColor(...statusMeta.pdfText);
  doc.text(badgeText, badgeX + badgeW / 2, 26, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(`Emissão: ${formatDateBR(quote.createdAt)}`, rightX, 33.5, { align: 'right' });
  doc.text(`Válido até: ${formatDateBR(quote.validUntil)}`, rightX, 38.5, { align: 'right' });

  // Client details card
  let y = 55;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BRAND_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentW, 25, 3, 3, 'FD');

  doc.setFillColor(...BRAND_MAUVE);
  doc.roundedRect(marginX, y, 2.2, 25, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...BRAND_MAUVE);
  doc.text('DADOS DO CLIENTE', marginX + 7, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...TEXT_DARK);
  doc.text(quote.clientName.trim() || 'Cliente não informado', marginX + 7, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...TEXT_MUTED);
  const contactParts: string[] = [];
  if (quote.clientPhone.trim()) contactParts.push(`Tel/WhatsApp: ${quote.clientPhone.trim()}`);
  if (quote.clientEmail.trim()) contactParts.push(`E-mail: ${quote.clientEmail.trim()}`);
  doc.text(
    contactParts.length > 0 ? contactParts.join('   •   ') : 'Contato não informado',
    marginX + 7,
    y + 19.5,
  );

  // Items table
  y += 33;
  const colIdxX = marginX + 4;
  const colDescX = marginX + 13;
  const colDescMaxW = 97;
  const colQtyX = marginX + 122;
  const colUnitX = marginX + 148;
  const colSubX = rightX - 4;

  const drawTableHeader = (headerY: number) => {
    doc.setFillColor(...BRAND_BLUSH);
    doc.roundedRect(marginX, headerY, contentW, 8.5, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...TEXT_DARK);
    doc.text('#', colIdxX, headerY + 5.6);
    doc.text('DESCRIÇÃO DO ITEM / SERVIÇO', colDescX, headerY + 5.6);
    doc.text('QTD.', colQtyX, headerY + 5.6, { align: 'center' });
    doc.text('UNITÁRIO', colUnitX, headerY + 5.6, { align: 'right' });
    doc.text('SUBTOTAL', colSubX, headerY + 5.6, { align: 'right' });
  };

  drawTableHeader(y);
  y += 10.5;

  const itemsToRender =
    quote.items.length > 0
      ? quote.items
      : [{ id: 'empty', description: 'Nenhum item informado', quantity: 0, unitPrice: 0 }];

  itemsToRender.forEach((item, index) => {
    const descLines = doc.splitTextToSize(item.description.trim() || 'Item sem descrição', colDescMaxW);
    const rowHeight = Math.max(9.5, descLines.length * 4.4 + 4);

    if (y + rowHeight > footerReservedY - 40) {
      doc.addPage([PAGE_WIDTH_MM, PAGE_HEIGHT_MM], 'portrait');
      doc.setFillColor(...BRAND_MAUVE);
      doc.rect(0, 0, PAGE_WIDTH_MM * 0.72, 4, 'F');
      doc.setFillColor(...BRAND_SAGE);
      doc.rect(PAGE_WIDTH_MM * 0.72, 0, PAGE_WIDTH_MM * 0.28, 4, 'F');
      y = 16;
      drawTableHeader(y);
      y += 10.5;
    }

    if (index % 2 === 1) {
      doc.setFillColor(252, 250, 248);
      doc.rect(marginX, y - 1, contentW, rowHeight, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(String(index + 1).padStart(2, '0'), colIdxX, y + 4.4);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...TEXT_DARK);
    doc.text(descLines, colDescX, y + 4.4);

    doc.text(String(item.quantity), colQtyX, y + 4.4, { align: 'center' });
    doc.text(formatCurrencyBRL(item.unitPrice), colUnitX, y + 4.4, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrencyBRL(calculateItemSubtotal(item)), colSubX, y + 4.4, {
      align: 'right',
    });

    doc.setDrawColor(240, 233, 227);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + rowHeight - 1, rightX, y + rowHeight - 1);

    y += rowHeight;
  });

  // Totals summary box (right aligned)
  const totals = calculateQuoteTotals(quote);
  y += 6;

  const summaryW = 74;
  const summaryX = rightX - summaryW;
  const extraRows = (totals.discount > 0 ? 1 : 0) + (totals.shipping > 0 ? 1 : 0);
  const summaryH = 19 + extraRows * 6;

  if (y + summaryH + 28 > footerReservedY) {
    doc.addPage([PAGE_WIDTH_MM, PAGE_HEIGHT_MM], 'portrait');
    y = 18;
  }

  doc.setFillColor(...BRAND_CREAM);
  doc.setDrawColor(...BRAND_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(summaryX, y, summaryW, summaryH, 3, 3, 'FD');

  let sy = y + 6.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text('Subtotal', summaryX + 5, sy);
  doc.setTextColor(...TEXT_DARK);
  doc.text(formatCurrencyBRL(totals.subtotal), rightX - 5, sy, { align: 'right' });

  if (totals.discount > 0) {
    sy += 6;
    doc.setTextColor(...BRAND_SAGE);
    doc.text('Desconto', summaryX + 5, sy);
    doc.text(`- ${formatCurrencyBRL(totals.discount)}`, rightX - 5, sy, { align: 'right' });
  }

  if (totals.shipping > 0) {
    sy += 6;
    doc.setTextColor(...TEXT_MUTED);
    doc.text('Frete / Entrega', summaryX + 5, sy);
    doc.setTextColor(...TEXT_DARK);
    doc.text(formatCurrencyBRL(totals.shipping), rightX - 5, sy, { align: 'right' });
  }

  // Total highlight strip inside summary box
  const totalStripY = y + summaryH - 10.5;
  doc.setFillColor(...BRAND_BLUSH);
  doc.roundedRect(summaryX + 1.5, totalStripY, summaryW - 3, 9, 2.2, 2.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...TEXT_DARK);
  doc.text('VALOR TOTAL', summaryX + 5, totalStripY + 6);
  doc.setFontSize(11);
  doc.setTextColor(...BRAND_MAUVE);
  doc.text(formatCurrencyBRL(totals.total), rightX - 5, totalStripY + 6.2, { align: 'right' });

  // Conditions & notes block (below summary or left column if tall enough)
  const conditionsY = y + summaryH + 10;
  const infoBlocks: Array<{ title: string; content: string }> = [];
  if (quote.deliveryTime.trim()) {
    infoBlocks.push({ title: 'PRAZO DE PRODUÇÃO / ENTREGA', content: quote.deliveryTime.trim() });
  }
  if (quote.paymentTerms.trim()) {
    infoBlocks.push({ title: 'CONDIÇÕES DE PAGAMENTO', content: quote.paymentTerms.trim() });
  }
  if (quote.notes.trim()) {
    infoBlocks.push({ title: 'OBSERVAÇÕES', content: quote.notes.trim() });
  }

  let cy = conditionsY;
  for (const block of infoBlocks) {
    const lines = doc.splitTextToSize(block.content, contentW - 10);
    const boxH = lines.length * 4.3 + 10.5;
    if (cy + boxH > footerReservedY) break;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BRAND_BORDER);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, cy, contentW, boxH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...BRAND_SAGE);
    doc.text(block.title, marginX + 5, cy + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.7);
    doc.setTextColor(...TEXT_DARK);
    doc.text(lines, marginX + 5, cy + 10.2);

    cy += boxH + 4;
  }

  // Footer stamped on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...BRAND_BORDER);
    doc.setLineWidth(0.3);
    doc.line(marginX, 279, rightX, 279);

    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(...LOGO_BRONZE_DARK);
    doc.text(
      'FluireStore · Papelaria personalizada feita com carinho',
      PAGE_WIDTH_MM / 2,
      284.5,
      { align: 'center' },
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      `Orçamento #${quote.number} · Valores válidos até ${formatDateBR(quote.validUntil)} · Página ${p} de ${totalPages}`,
      PAGE_WIDTH_MM / 2,
      289.2,
      { align: 'center' },
    );

    // Bottom accent stripe
    doc.setFillColor(...BRAND_SAGE);
    doc.rect(0, PAGE_HEIGHT_MM - 3, PAGE_WIDTH_MM * 0.28, 3, 'F');
    doc.setFillColor(...BRAND_MAUVE);
    doc.rect(PAGE_WIDTH_MM * 0.28, PAGE_HEIGHT_MM - 3, PAGE_WIDTH_MM * 0.72, 3, 'F');
  }

  return doc;
}

export async function generateQuotePdfFile(
  quote: Quote,
  customLogoDataUrl?: string | null,
): Promise<File> {
  const doc = await generateQuotePdf(quote, { customLogoDataUrl });
  const blob = doc.output('blob');
  const safeNum = quote.number.replace(/[^a-zA-Z0-9_-]/g, '-');
  return new File([blob], `orcamento-fluirestore-${safeNum}.pdf`, {
    type: 'application/pdf',
  });
}

export async function downloadQuotePdf(
  quote: Quote,
  customLogoDataUrl?: string | null,
): Promise<void> {
  const doc = await generateQuotePdf(quote, { customLogoDataUrl });
  const safeNum = quote.number.replace(/[^a-zA-Z0-9_-]/g, '-');
  doc.save(`orcamento-fluirestore-${safeNum}.pdf`);
}
