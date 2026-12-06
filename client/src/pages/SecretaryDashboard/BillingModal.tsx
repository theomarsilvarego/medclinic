import React, { useEffect } from "react";
import { AlertTriangle, Banknote, CreditCard, QrCode, Trash2, WalletCards, X } from "lucide-react";
import { money } from "../../lib/app";
import { todayLocal, toCents } from "../../lib/finance";
import { accountMatchesMethod } from "./billingHelpers";

type RequestItem = { id: number; kind: "EXAME" | "ULTRASSOM" | "INJETAVEL" | "PROCEDIMENTO" | "CONSULTA"; category: string; title: string; amount: number | null };
export type PaymentMethod = "PIX" | "DEBIT_CARD" | "CREDIT_CARD" | "CASH";
export type PaymentAccount = { id: number; name: string; type: "CASH" | "BANK" | "OTHER" };
export type PaymentLine = { id: string; method: PaymentMethod; amount: string; paymentDate: string; accountId: string; installments: number };

type Props = {
  patientName: string;
  visitLabel: string;
  error: string;
  billingItems: RequestItem[];
  billingItemKeys: string[];
  toggleItem: (key: string) => void;
  billingSelected: boolean;
  paymentLines: PaymentLine[];
  paymentAccounts: PaymentAccount[];
  accountsLoading: boolean;
  updatePaymentLine: (id: string, patch: Partial<PaymentLine>) => void;
  addPaymentLine: (method: PaymentMethod) => void;
  removePaymentLine: (id: string) => void;
  discountEnabled: boolean;
  toggleDiscount: (enabled: boolean) => void;
  discountEligible: boolean;
  billableItems: RequestItem[];
  billingSubtotal: number;
  billingDiscount: number;
  billingTotal: number;
  paymentsTotal: number;
  paymentsOverTotal: boolean;
  paymentLinesValid: boolean;
  confirmBilling: () => void;
  close: () => void;
};

const methods: { value: PaymentMethod; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { value: "PIX", label: "Pix", icon: QrCode },
  { value: "CASH", label: "Dinheiro", icon: Banknote },
  { value: "DEBIT_CARD", label: "Débito", icon: WalletCards },
  { value: "CREDIT_CARD", label: "Crédito", icon: CreditCard },
];
const accountTypeLabel: Record<PaymentAccount["type"], string> = { CASH: "Caixa físico", BANK: "Conta bancária", OTHER: "Outra conta" };
const hasPrice = (item: RequestItem) => item.amount !== null && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0;

export function BillingModal(props: Props) {
  const { patientName, visitLabel, error, billingItems, billingItemKeys, toggleItem, billingSelected: saving, paymentLines, paymentAccounts, accountsLoading,
    updatePaymentLine, addPaymentLine, removePaymentLine, discountEnabled, toggleDiscount, discountEligible, billableItems,
    billingSubtotal, billingDiscount, billingTotal, paymentsTotal, paymentsOverTotal, paymentLinesValid, confirmBilling, close } = props;

  const totalCents = toCents(billingTotal);
  const paidCents = toCents(paymentsTotal);
  const remainingCents = totalCents - paidCents;
  const today = todayLocal();
  const futureDate = paymentLines.some((line) => line.paymentDate > today);
  const discountApplied = billingDiscount > 0;
  const canConfirm = billableItems.length > 0 && !saving && !paymentsOverTotal && paymentLinesValid && !futureDate;

  const status = !billableItems.length ? { tone: "none", text: "Selecione ao menos um item." }
    : paymentsOverTotal ? { tone: "error", text: `Os recebimentos excedem o total em ${money(-remainingCents / 100)}.` }
    : futureDate ? { tone: "error", text: "A data do pagamento não pode estar no futuro." }
    : !paymentLinesValid ? { tone: "error", text: "Preencha valor, data e conta de cada recebimento." }
    : paidCents === 0 ? { tone: "open", text: "A venda ficará pendente, sem recebimento." }
    : remainingCents > 0 ? { tone: "open", text: `Pagamento parcial: ficarão ${money(remainingCents / 100)} em aberto.` }
    : { tone: "paid", text: "A venda será quitada." };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, close]);

  return (
    <div className="modal-backdrop secretary-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && close()}>
      <section className="modal secretary-billing-dialog" role="dialog" aria-modal="true" aria-labelledby="secretary-billing-confirm-title">
        <header className="modal-header secretary-dialog-header">
          <div>
            <p className="eyebrow">COBRANÇA · PAGAMENTO</p>
            <h2 id="secretary-billing-confirm-title">Faturar selecionadas</h2>
            <p className="secretary-bill-patient"><span className="modal-identification-code" aria-label="Código do modal A010">A010</span><strong>{patientName}</strong><span>{visitLabel}</span></p>
          </div>
          <button className="icon-button" type="button" onClick={close} disabled={saving} aria-label="Fechar faturamento"><X size={18} /></button>
        </header>

        <div className="secretary-billing-dialog-content">
          <div className="secretary-billing-column">
            <h3><span className="secretary-bill-step">1</span>Itens <small>{billableItems.length} de {billingItems.length}</small></h3>
            <div className="secretary-billing-selection-list">
              {billingItems.map((item) => {
                const key = `${item.kind}:${item.id}`;
                const priced = hasPrice(item);
                return (
                  <label className={`secretary-billing-selection-item${priced ? "" : " secretary-billing-unpriced"}`} key={key}>
                    <input type="checkbox" checked={priced && billingItemKeys.includes(key)} disabled={!priced || saving} onChange={() => toggleItem(key)} />
                    <span className="secretary-billing-item-copy">
                      <span className={`secretary-request-tag secretary-tag-${item.kind.toLowerCase()}`}>{item.category}</span>
                      <strong>{item.title}</strong>
                      {!priced && <small>Sem valor. Informe o preço no cadastro para faturar.</small>}
                    </span>
                    <strong className="secretary-billing-item-price">{priced ? money(Number(item.amount)) : "—"}</strong>
                  </label>
                );
              })}
            </div>

            <div className="secretary-billing-summary">
              <div><span>Subtotal</span><strong>{money(billingSubtotal)}</strong></div>
              {discountApplied && <div className="discount"><span>Desconto de 5%</span><strong>− {money(billingDiscount)}</strong></div>}
              <div className="total"><span>Total da venda</span><strong>{money(billingTotal)}</strong></div>
            </div>

            <label className={`secretary-discount-toggle${!discountEligible ? " disabled" : ""}`}>
              <span>
                <strong>Desconto de 5% à vista</strong>
                <small>{discountApplied ? `Economia de ${money(billingDiscount)}.`
                  : discountEligible ? `Ficaria ${money((toCents(billingSubtotal) - Math.round(toCents(billingSubtotal) * 0.05)) / 100)}.`
                  : "Exige um único recebimento integral em Pix ou dinheiro."}</small>
              </span>
              <input type="checkbox" checked={discountEnabled && discountEligible} disabled={!discountEligible || saving} onChange={(event) => toggleDiscount(event.target.checked)} />
              <i aria-hidden="true" />
            </label>
          </div>

          <div className="secretary-billing-column">
            <h3><span className="secretary-bill-step">2</span>Recebimentos</h3>
            <p className="secretary-bill-hint">Para dividir, reduza o valor de um recebimento e toque em outra forma: o restante vem preenchido.</p>
            <div className="secretary-bill-methods" role="group" aria-label="Adicionar recebimento">
              {methods.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" onClick={() => addPaymentLine(value)} disabled={saving || paymentLines.length >= 30}>
                  <Icon size={18} />{label}
                </button>
              ))}
            </div>

            {paymentLines.length === 0 && <p className="secretary-bill-empty">Nenhum recebimento. Você pode gerar a venda agora e receber depois.</p>}

            <div className="secretary-payment-lines">
              {paymentLines.map((line, index) => {
                const account = paymentAccounts.find((item) => String(item.id) === line.accountId);
                const hasMatch = paymentAccounts.some((item) => accountMatchesMethod(item, line.method));
                const missing = toCents(line.amount) + remainingCents;
                return (
                  <article className="secretary-payment-line" key={line.id}>
                    <div className="secretary-payment-line-heading">
                      <strong>Recebimento {index + 1}</strong>
                      <button type="button" className="icon-button secretary-remove-payment" onClick={() => removePaymentLine(line.id)} disabled={saving} aria-label={`Remover recebimento ${index + 1}`} title="Remover recebimento"><Trash2 size={15} /></button>
                    </div>
                    <div className="secretary-payment-fields">
                      <label><span>Forma de pagamento</span>
                        <select value={line.method} disabled={saving} onChange={(event) => updatePaymentLine(line.id, { method: event.target.value as PaymentMethod })}>
                          {methods.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label><span>Valor recebido (R$)</span>
                        <input type="number" inputMode="decimal" min="0.01" step="0.01" value={line.amount} disabled={saving} onChange={(event) => updatePaymentLine(line.id, { amount: event.target.value })} />
                      </label>
                      <label><span>Data do pagamento</span>
                        <input type="date" max={today} value={line.paymentDate} disabled={saving} onChange={(event) => updatePaymentLine(line.id, { paymentDate: event.target.value })} />
                      </label>
                      <label><span>Conta de destino</span>
                        <select required value={line.accountId} disabled={saving || accountsLoading} onChange={(event) => updatePaymentLine(line.id, { accountId: event.target.value })}>
                          <option value="">{accountsLoading ? "Carregando…" : "Selecione a conta"}</option>
                          {paymentAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {accountTypeLabel[item.type]}</option>)}
                        </select>
                      </label>
                      {line.method === "CREDIT_CARD" && (
                        <label className="secretary-bill-wide"><span>Parcelas no crédito</span>
                          <select value={line.installments} disabled={saving} onChange={(event) => updatePaymentLine(line.id, { installments: Number(event.target.value) })}>
                            {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}x de {money((Number(line.amount) || 0) / count)}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                    {remainingCents !== 0 && missing > 0 && !discountEnabled && (
                      <button type="button" className="secretary-link" disabled={saving} onClick={() => updatePaymentLine(line.id, { amount: (missing / 100).toFixed(2) })}>
                        Ajustar para {money(missing / 100)}
                      </button>
                    )}
                    {!accountsLoading && !hasMatch && (
                      <p className="secretary-bill-warning"><AlertTriangle size={13} />{line.method === "CASH" ? "Nenhum caixa físico aberto. Abra o caixa antes de receber em dinheiro." : "Nenhuma conta bancária ativa para esta forma."}</p>
                    )}
                    {account && !accountMatchesMethod(account, line.method) && (
                      <p className="secretary-bill-warning"><AlertTriangle size={13} />Confira a conta: {line.method === "CASH" ? "dinheiro normalmente entra no caixa físico." : "esta forma normalmente não entra no caixa físico."}</p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="modal-footer secretary-billing-dialog-footer">
          {error && <div className="error secretary-bill-error" role="alert">{error}</div>}
          <div className="secretary-bill-totals">
            <div><span>Total</span><strong>{money(billingTotal)}</strong></div>
            <div className="is-paid"><span>Recebendo</span><strong>{money(paymentsTotal)}</strong></div>
            <div className={remainingCents !== 0 ? "is-open" : ""}><span>{remainingCents < 0 ? "Excedente" : "Em aberto"}</span><strong>{money(Math.abs(remainingCents) / 100)}</strong></div>
          </div>
          <p className={`secretary-bill-status is-${status.tone}`} aria-live="polite">{status.text}</p>
          <div className="secretary-bill-actions">
            <button className="secondary" type="button" onClick={close} disabled={saving}>Cancelar</button>
            <button className="primary" type="button" onClick={() => void confirmBilling()} disabled={!canConfirm}>
              {saving ? "Registrando…" : paidCents === 0 ? "Gerar venda pendente" : remainingCents > 0 ? `Gerar venda e receber ${money(paymentsTotal)}` : `Receber ${money(paymentsTotal)} e concluir`}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
