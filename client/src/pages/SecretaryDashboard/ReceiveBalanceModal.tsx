import React, { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { money, request } from "../../lib/app";
import { newKey, todayLocal, toCents } from "../../lib/finance";
import type { PaymentAccount } from "./BillingModal";
import type { VisitSale } from "./secretaryFinance";

type Props = { sale: VisitSale; patient: string; close: () => void; onSaved: (message: string) => void };

export function ReceiveBalanceModal({ sale, patient, close, onSaved }: Props) {
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [amount, setAmount] = useState(sale.balance.toFixed(2));
  const [method, setMethod] = useState("PIX");
  const [installments, setInstallments] = useState(1);
  const [accountId, setAccountId] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayLocal());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey] = useState(newKey);

  useEffect(() => {
    request("/secretary/dashboard/payment-accounts")
      .then((rows: PaymentAccount[]) => { setAccounts(rows || []); setAccountId((current) => current || String(rows?.[0]?.id || "")); })
      .catch((cause: Error) => setError(cause.message));
  }, []);

  const amountCents = toCents(amount);
  const remaining = (toCents(sale.balance) - amountCents) / 100;
  const valid = amountCents > 0 && remaining >= 0 && Number(accountId) > 0 && Boolean(paymentDate);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    setSaving(true); setError("");
    try {
      await request(`/secretary/dashboard/receivables/${sale.receivableId}/payments`, { method: "POST", body: JSON.stringify({ amount: amountCents / 100, accountId: Number(accountId), paymentDate, method, installments: method === "CREDIT_CARD" ? installments : 1, idempotencyKey }) });
      onSaved(`Recebimento de ${money(amountCents / 100)} registrado para ${patient}.`);
    } catch (cause: any) {
      setError(cause.message || "Não foi possível registrar o recebimento.");
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop secretary-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && close()}>
      <section className="modal secretary-dialog" role="dialog" aria-modal="true" aria-labelledby="secretary-receive-title">
        <header className="modal-header secretary-dialog-header">
          <div>
            <p className="eyebrow">COBRANÇA · RECEBIMENTO</p>
            <h2 id="secretary-receive-title">Receber saldo</h2>
            <span className="modal-identification-code" aria-label="Código do modal A014">A014</span>
            <span>{patient} · {sale.code} · saldo {money(sale.balance)}</span>
          </div>
          <button className="icon-button" type="button" onClick={close} disabled={saving} aria-label="Fechar recebimento"><X size={18} /></button>
        </header>
        <form className="secretary-dialog-content" onSubmit={submit}>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="secretary-payment-fields">
            <label><span>Forma de pagamento</span>
              <select value={method} onChange={(event) => { setMethod(event.target.value); setInstallments(1); }}>
                <option value="PIX">Pix</option><option value="DEBIT_CARD">Cartão de débito</option><option value="CREDIT_CARD">Cartão de crédito</option><option value="CASH">Dinheiro</option>
              </select>
            </label>
            <label><span>Valor recebido</span><input required type="number" min="0.01" max={sale.balance} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <label><span>Data do pagamento</span><input required type="date" max={todayLocal()} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
            <label><span>Conta de destino</span>
              <select required value={accountId} onChange={(event) => setAccountId(event.target.value)}>
                <option value="">Selecione a conta</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            {method === "CREDIT_CARD" && (
              <label><span>Parcelas no crédito</span>
                <select value={installments} onChange={(event) => setInstallments(Number(event.target.value))}>
                  {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}x · {money((amountCents / 100) / count)}</option>)}
                </select>
              </label>
            )}
          </div>
          <p className="secretary-summary-only-note">{remaining < 0 ? "O valor excede o saldo pendente." : remaining > 0 ? `Ficará em aberto: ${money(remaining)}.` : "Este recebimento quita a venda."}</p>
          <div className="modal-footer">
            <button type="button" className="secondary" onClick={close} disabled={saving}>Cancelar</button>
            <button type="submit" className="primary" disabled={!valid || saving}><Check size={16} />{saving ? "Registrando…" : "Confirmar recebimento"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
