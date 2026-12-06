import React, { useState } from "react";
import { X } from "lucide-react";
import { money, request, type Row } from "../../lib/app";
import { newKey, paymentMethodLabel, toCents } from "../../lib/finance";

type Props = { kind: "receivables" | "payables"; entry: { id: number; description: string; raw: Row } | null; onClose: () => void; onReversed: () => Promise<void> };

export function PaymentHistoryModal({ kind, entry, onClose, onReversed }: Props) {
  const [target, setTarget] = useState<Row | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!entry) return null;
  const payments: Row[] = [...(entry.raw.payments || [])].sort((a, b) => String(a.paymentDate).localeCompare(String(b.paymentDate)) || a.id - b.id);
  const available = (payment: Row) => (toCents(payment.amount) - toCents(payment.reversedAmount)) / 100;

  function start(payment: Row) { setTarget(payment); setAmount(available(payment).toFixed(2)); setReason(""); setError(""); setKey(newKey()); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!target) return;
    setSaving(true); setError("");
    try {
      await request(`/financial/${kind}/${entry!.id}/reversals`, { method: "POST", body: JSON.stringify({ paymentId: target.id, amount: Number(amount), reason, idempotencyKey: key }) });
      setTarget(null);
      await onReversed();
    } catch (cause: any) { setError(cause.message || "Não foi possível estornar o pagamento."); }
    finally { setSaving(false); }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <section className="modal financial-history-modal" role="dialog" aria-modal="true" aria-labelledby="financial-history-title">
        <div className="modal-header">
          <div>
            <p className="eyebrow">HISTÓRICO FINANCEIRO</p>
            <h2 id="financial-history-title">Pagamentos registrados</h2>
            <span className="modal-identification-code" aria-label="Código do modal A015">A015</span>
            <small>{entry.description}</small>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Fechar"><X size={19} /></button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <ul className="finance-overdue-list">
          {payments.map((payment) => (
            <li key={payment.id}>
              <div>
                <strong>{new Date(`${String(payment.paymentDate).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")} · {paymentMethodLabel[payment.method] || payment.method}{payment.method === "CREDIT_CARD" ? ` ${payment.installments || 1}x` : ""}</strong>
                <small>{payment.account?.name || "—"}{Number(payment.reversedAmount) > 0 ? ` · estornado ${money(Number(payment.reversedAmount))}` : ""}</small>
              </div>
              <div>
                <strong>{money(available(payment))}</strong>
                {available(payment) > 0 && <button type="button" className="secondary financial-row-action" onClick={() => start(payment)}>Estornar</button>}
              </div>
            </li>
          ))}
        </ul>
        {target && (
          <form onSubmit={submit}>
            <label>Valor do estorno<input required type="number" min="0.01" max={available(target)} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <label>Motivo<input required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
            <div className="modal-footer">
              <button type="button" className="secondary" onClick={() => setTarget(null)} disabled={saving}>Voltar</button>
              <button type="submit" className="primary" disabled={saving}>{saving ? "Estornando…" : "Confirmar estorno"}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
