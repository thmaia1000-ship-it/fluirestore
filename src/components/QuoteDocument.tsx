import React from 'react';
import {
  calculateItemSubtotal,
  calculateQuoteTotals,
  formatCurrencyBRL,
  formatDateBR,
  QUOTE_STATUS_META,
  type Quote,
} from '../lib/quotes';
import { FluireLogo } from './FluireLogo';

export interface QuoteDocumentProps {
  quote: Quote;
  customLogoDataUrl?: string | null;
  mode: 'preview' | 'print';
}

export const QuoteDocument: React.FC<QuoteDocumentProps> = ({
  quote,
  customLogoDataUrl = null,
  mode,
}) => {
  const totals = calculateQuoteTotals(quote);
  const statusMeta = QUOTE_STATUS_META[quote.status];

  const isPrint = mode === 'print';

  const contactItems: string[] = [];
  if (quote.clientPhone.trim()) {
    contactItems.push(`Tel/WhatsApp: ${quote.clientPhone.trim()}`);
  }
  if (quote.clientEmail.trim()) {
    contactItems.push(`E-mail: ${quote.clientEmail.trim()}`);
  }

  return (
    <div
      className={
        isPrint
          ? 'print-only'
          : 'mx-auto w-full max-w-[794px] overflow-hidden rounded-xl border border-[#e7ddd4] bg-white shadow-[0_14px_40px_rgba(74,52,46,0.08)]'
      }
      data-testid={isPrint ? 'print-quote' : 'quote-preview-page'}
      aria-hidden={isPrint ? true : undefined}
    >
      <div
        className="flex flex-col bg-white text-[#3a2e2b]"
        style={
          isPrint
            ? { width: '210mm', height: '297mm', boxSizing: 'border-box' }
            : { minHeight: '960px' }
        }
      >
        {/* Top brand stripe */}
        <div className="flex h-2 w-full shrink-0">
          <div className="w-[72%] bg-[#b86b77]" />
          <div className="w-[28%] bg-[#7e9a8b]" />
        </div>

        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#ebe0d7] bg-[#faf7f4] px-7 py-6 sm:flex-row sm:items-center sm:px-10">
          <FluireLogo customLogoDataUrl={customLogoDataUrl} size="lg" />

          <div className="text-left sm:text-right">
            <p className="text-lg font-bold tracking-tight text-[#3a2e2b]">
              ORÇAMENTO #{quote.number}
            </p>
            <span
              className={`mt-1.5 inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
            >
              {statusMeta.label}
            </span>
            <div className="mt-2 space-y-0.5 text-xs text-[#7c6660]">
              <p>Emissão: {formatDateBR(quote.createdAt)}</p>
              <p>Válido até: {formatDateBR(quote.validUntil)}</p>
            </div>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 space-y-6 px-7 py-7 sm:px-10">
          {/* Client card */}
          <div className="relative overflow-hidden rounded-2xl border border-[#ebe0d7] bg-white px-5 py-4 pl-6">
            <div className="absolute bottom-0 left-0 top-0 w-1.5 bg-[#b86b77]" />
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#b86b77]">
              Dados do Cliente
            </p>
            <p className="mt-1 text-base font-bold text-[#3a2e2b]">
              {quote.clientName.trim() || 'Cliente não informado'}
            </p>
            <p className="mt-0.5 text-xs text-[#7c6660]">
              {contactItems.length > 0
                ? contactItems.join('   •   ')
                : 'Contato não informado'}
            </p>
          </div>

          {/* Items table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#fbf0ee] text-[11px] font-bold uppercase tracking-wider text-[#3a2e2b]">
                  <th className="w-10 rounded-l-lg px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Descrição do Item / Serviço</th>
                  <th className="w-16 px-3 py-2.5 text-center">Qtd.</th>
                  <th className="w-28 px-3 py-2.5 text-right">Unitário</th>
                  <th className="w-28 rounded-r-lg px-3 py-2.5 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e9e2] text-sm">
                {quote.items.length > 0 ? (
                  quote.items.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={idx % 2 === 1 ? 'bg-[#fcfaf8]' : 'bg-white'}
                    >
                      <td className="px-3 py-3 text-xs font-medium text-[#8f756d]">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 text-[#3a2e2b]">
                        {item.description.trim() || 'Item sem descrição'}
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-[#5a4540]">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#5a4540]">
                        {formatCurrencyBRL(item.unitPrice)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#3a2e2b]">
                        {formatCurrencyBRL(calculateItemSubtotal(item))}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-xs text-[#8f756d]"
                    >
                      Nenhum item cadastrado neste orçamento.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Totals box */}
          <div className="flex justify-end">
            <div className="w-full max-w-[290px] overflow-hidden rounded-2xl border border-[#ebe0d7] bg-[#faf7f4] p-3">
              <div className="space-y-1.5 px-2 pb-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#7c6660]">Subtotal</span>
                  <span className="font-medium tabular-nums text-[#3a2e2b]">
                    {formatCurrencyBRL(totals.subtotal)}
                  </span>
                </div>
                {totals.discount > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#5e7a6b]">Desconto</span>
                    <span className="font-medium tabular-nums text-[#5e7a6b]">
                      - {formatCurrencyBRL(totals.discount)}
                    </span>
                  </div>
                )}
                {totals.shipping > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#7c6660]">Frete / Entrega</span>
                    <span className="font-medium tabular-nums text-[#3a2e2b]">
                      {formatCurrencyBRL(totals.shipping)}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#fbf0ee] px-3 py-2.5">
                <span className="text-xs font-bold uppercase tracking-wide text-[#3a2e2b]">
                  Valor Total
                </span>
                <span className="text-base font-bold tabular-nums text-[#b86b77]">
                  {formatCurrencyBRL(totals.total)}
                </span>
              </div>
            </div>
          </div>

          {/* Conditions & Notes */}
          <div className="space-y-3">
            {quote.deliveryTime.trim() && (
              <div className="rounded-xl border border-[#ebe0d7] bg-white px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7e9a8b]">
                  Prazo de Produção / Entrega
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#3a2e2b]">
                  {quote.deliveryTime.trim()}
                </p>
              </div>
            )}

            {quote.paymentTerms.trim() && (
              <div className="rounded-xl border border-[#ebe0d7] bg-white px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7e9a8b]">
                  Condições de Pagamento
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#3a2e2b]">
                  {quote.paymentTerms.trim()}
                </p>
              </div>
            )}

            {quote.notes.trim() && (
              <div className="rounded-xl border border-[#ebe0d7] bg-white px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7e9a8b]">
                  Observações
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#3a2e2b]">
                  {quote.notes.trim()}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-auto shrink-0">
          <div className="mx-7 border-t border-[#ebe0d7] py-4 text-center sm:mx-10">
            <p className="font-display text-base italic text-[#b86b77]">
              FluireStore · Papelaria personalizada feita com carinho
            </p>
            <p className="mt-0.5 text-[11px] text-[#8f756d]">
              Orçamento #{quote.number} · Valores válidos até {formatDateBR(quote.validUntil)}
            </p>
          </div>
          <div className="flex h-1.5 w-full">
            <div className="w-[28%] bg-[#7e9a8b]" />
            <div className="w-[72%] bg-[#b86b77]" />
          </div>
        </div>
      </div>
    </div>
  );
};
