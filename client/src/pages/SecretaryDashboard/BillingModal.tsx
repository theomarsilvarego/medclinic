import React from "react";
import { Plus, Trash2, X } from "lucide-react";
import { money } from "../../lib/app";

type RequestItem = { id: number; kind: "EXAME" | "ULTRASSOM" | "INJETAVEL" | "PROCEDIMENTO" | "CONSULTA"; category: string; title: string; amount: number | null };
export type PaymentMethod = "PIX" | "DEBIT_CARD" | "CREDIT_CARD" | "CASH";
export type PaymentAccount = { id: number; name: string; type: "CASH" | "BANK" | "OTHER" };
export type PaymentLine = { id: string; method: PaymentMethod; amount: string; paymentDate: string; accountId: string; installments: number };

type Props = {
  billingItems: RequestItem[];
  billingItemKeys: string[];
  setBillingItemKeys: React.Dispatch<React.SetStateAction<string[]>>;
  billingSelected: boolean;
  setError: (value: string) => void;
  paymentLines: PaymentLine[];
  paymentAccounts: PaymentAccount[];
  updatePaymentLine: (id: string, patch: Partial<PaymentLine>) => void;
  addPaymentLine: () => void;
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

const paymentLabels: Record<PaymentMethod, string> = {
  PIX: "Pix",
  DEBIT_CARD: "Cartão de débito",
  CREDIT_CARD: "Cartão de crédito",
  CASH: "Dinheiro",
};
const accountTypeLabel: Record<PaymentAccount["type"], string> = {
  CASH: "Caixa físico",
  BANK: "Conta bancária",
  OTHER: "Outra conta",
};

export function BillingModal({
  billingItems,
  billingItemKeys,
  setBillingItemKeys,
  billingSelected,
  setError,
  paymentLines,
  paymentAccounts,
  updatePaymentLine,
  addPaymentLine,
  removePaymentLine,
  discountEnabled,
  toggleDiscount,
  discountEligible,
  billableItems,
  billingSubtotal,
  billingDiscount,
  billingTotal,
  paymentsTotal,
  paymentsOverTotal,
  paymentLinesValid,
  confirmBilling,
  close,
}: Props) {
  const requestKey = (item: RequestItem) => `${item.kind}:${item.id}`;
  const remaining = Math.max(0, Math.round((billingTotal - paymentsTotal) * 100) / 100);

  return (
    <div
      className="modal-backdrop secretary-modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && !billingSelected && close()}
    >
      <section
        className="modal secretary-billing-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="secretary-billing-confirm-title"
      >
        <header className="modal-header secretary-dialog-header">
          <div>
            <p className="eyebrow">COBRANÇA · PAGAMENTO</p>
            <h2 id="secretary-billing-confirm-title">Faturar selecionadas</h2>
            <span className="modal-identification-code" aria-label="Código do modal A010">A010</span>
            <span>Informe um ou mais recebimentos. Sem pagamentos informados, a venda será criada com saldo pendente.</span>
          </div>
          <button className="icon-button" type="button" onClick={close} disabled={billingSelected} aria-label="Fechar faturamento">
            <X size={18} />
          </button>
        </header>

        <div className="secretary-billing-dialog-content">
          <div className="secretary-billing-column">
            <h3>Itens a faturar</h3>
            <div className="secretary-billing-selection-list">
              {billingItems.map((item) => {
                const hasValue = item.amount !== null && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0;
                return (
                  <div className={`secretary-billing-selection-item${hasValue ? "" : " secretary-billing-unpriced"}`} key={requestKey(item)}>
                    <label className="secretary-billing-item-check">
                      <input
                        type="checkbox"
                        checked={billingItemKeys.includes(requestKey(item))}
                        disabled={!hasValue || billingSelected}
                        onChange={() => setBillingItemKeys((current) => current.includes(requestKey(item)) ? current.filter((key) => key !== requestKey(item)) : [...current, requestKey(item)])}
                        aria-label={`Incluir ${item.title} no faturamento`}
                      />
                    </label>
                    <div className="secretary-billing-item-copy">
                      <span className={`secretary-request-tag secretary-tag-${item.kind.toLowerCase()}`}>{item.category}</span>
                      <strong>{item.title}</strong>
                      {!hasValue && <small>Sem valor informado · não pode ser faturado</small>}
                    </div>
                    {hasValue ? (
                      <strong className="secretary-billing-item-price">{money(Number(item.amount))}</strong>
                    ) : (
                      <button type="button" className="secretary-inform-value" onClick={() => setError(`Informe o valor de ${item.title} no cadastro correspondente.`)}>Informar valor</button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="secretary-billing-column">
            <div className="secretary-payment-heading">
              <div>
                <h3>Pagamentos</h3>
                <p>Registre cada forma, valor e data. Valores parciais deixam o saldo restante em aberto.</p>
              </div>
              <button className="secondary secretary-add-payment" type="button" onClick={addPaymentLine} disabled={billingSelected || paymentLines.length >= 30}>
                <Plus size={15} /> Adicionar
              </button>
            </div>

            {paymentAccounts.length === 0 && paymentLines.length > 0 && (
              <p className="secretary-payment-account-note">Nenhuma conta financeira apta para recebimento. Abra o caixa físico ou cadastre/ative uma conta bancária. Você ainda pode faturar sem registrar pagamento removendo as linhas.</p>
            )}

            <div className="secretary-payment-lines">
              {paymentLines.map((line, index) => (
                <article className="secretary-payment-line" key={line.id}>
                  <div className="secretary-payment-line-heading">
                    <strong>Recebimento {index + 1}</strong>
                    <button type="button" className="icon-button secretary-remove-payment" onClick={() => removePaymentLine(line.id)} disabled={billingSelected} aria-label={`Remover recebimento ${index + 1}`} title="Remover recebimento">
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="secretary-payment-fields">
                    <label>
                      <span>Forma de pagamento</span>
                      <select value={line.method} disabled={billingSelected} onChange={(event) => updatePaymentLine(line.id, { method: event.target.value as PaymentMethod })}>
                        {(Object.entries(paymentLabels) as [PaymentMethod, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label>
                      <span>Valor recebido</span>
                      <input type="number" min="0.01" step="0.01" value={line.amount} disabled={billingSelected} onChange={(event) => updatePaymentLine(line.id, { amount: event.target.value })} />
                    </label>
                    <label>
                      <span>Data do pagamento</span>
                      <input type="date" value={line.paymentDate} disabled={billingSelected} onChange={(event) => updatePaymentLine(line.id, { paymentDate: event.target.value })} />
                    </label>
                    <label>
                      <span>Conta de destino</span>
                      <select required value={line.accountId} disabled={billingSelected || paymentAccounts.length === 0} onChange={(event) => updatePaymentLine(line.id, { accountId: event.target.value })}>
                        <option value="">Selecione a conta</option>
                        {paymentAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {accountTypeLabel[account.type]}</option>)}
                      </select>
                    </label>
                    {line.method === "CREDIT_CARD" && (
                      <label>
                        <span>Parcelas no crédito</span>
                        <select value={line.installments} disabled={billingSelected} onChange={(event) => updatePaymentLine(line.id, { installments: Number(event.target.value) })}>
                          {Array.from({ length: 6 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}x · {money((Number(line.amount) || 0) / value)}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <label className={`secretary-discount-toggle${!discountEligible ? " disabled" : ""}`}>
              <span>
                <strong>Aplicar desconto de 5%</strong>
                <small>Somente para pagamento integral em uma única linha via Pix ou dinheiro.</small>
              </span>
              <input type="checkbox" checked={discountEnabled && discountEligible} disabled={!discountEligible || billingSelected} onChange={(event) => toggleDiscount(event.target.checked)} />
              <i aria-hidden="true" />
            </label>

            <div className="secretary-billing-summary">
              <div><span>Subtotal ({billableItems.length} {billableItems.length === 1 ? "item" : "itens"})</span><strong>{money(billingSubtotal)}</strong></div>
              <div className="discount"><span>Desconto {billingDiscount ? "5%" : "0%"}</span><strong>− {money(billingDiscount)}</strong></div>
              <div className="total"><span>Total da venda</span><strong>{money(billingTotal)}</strong></div>
              <div><span>Total recebido informado</span><strong>{money(paymentsTotal)}</strong></div>
              <div><span>Saldo após pagamentos</span><strong>{money(remaining)}</strong></div>
              {paymentsOverTotal && <small className="secretary-payment-error">A soma dos pagamentos excede o total da venda.</small>}
              {!paymentLinesValid && paymentLines.length > 0 && !paymentsOverTotal && <small className="secretary-payment-error">Preencha valor, data e conta para cada recebimento.</small>}
              {paymentLines.length === 0 ? <small>A venda será criada sem baixa; registre o recebimento depois em Contas a receber.</small> : <small>Os recebimentos serão lançados no Caixa e vinculados a esta venda.</small>}
            </div>
          </div>
        </div>

        <footer className="modal-footer secretary-billing-dialog-footer">
          <button className="secondary" type="button" onClick={close} disabled={billingSelected}>Cancelar</button>
          <button className="primary" type="button" onClick={() => void confirmBilling()} disabled={!billableItems.length || billingSelected || paymentsOverTotal || !paymentLinesValid}>
            {billingSelected ? "Registrando…" : `Gerar venda · ${money(billingTotal)}`}
          </button>
        </footer>
      </section>
    </div>
  );
}
