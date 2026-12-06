import React, { useEffect, useState } from "react";
import { money, request, type Row } from "../../lib/app";
import { paymentMethodLabel, todayLocal } from "../../lib/finance";

const agingRows: [string, string][] = [["overdue60", "Vencido +60 dias"], ["overdue30", "Vencido 31–60 dias"], ["overdue", "Vencido 1–30 dias"], ["today", "Vence hoje"], ["next7", "Próximos 7 dias"], ["next30", "8–30 dias"], ["later", "Após 30 dias"]];

function Bars({ title, rows, empty }: { title: string; rows: { label: string; amount: number; count?: number; alert?: boolean }[]; empty: string }) {
  const max = Math.max(...rows.map((row) => row.amount), 0);
  return (
    <article className="finance-card">
      <h2>{title}</h2>
      {max <= 0 ? <p className="muted">{empty}</p> : (
        <ul className="finance-bars">
          {rows.map((row) => (
            <li key={row.label} className={row.alert && row.amount > 0 ? "is-alert" : ""}>
              <div><span>{row.label}{row.count ? ` (${row.count})` : ""}</span><strong>{money(row.amount)}</strong></div>
              <i aria-hidden="true"><b style={{ width: `${(row.amount / max) * 100}%` }} /></i>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function OverdueList({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <article className="finance-card">
      <h2>{title}</h2>
      {!rows.length ? <p className="muted">Nada em atraso.</p> : (
        <ul className="finance-overdue-list">
          {rows.map((row) => (
            <li key={row.id}>
              <div><strong>{row.person}</strong><small>{row.title}</small></div>
              <div><strong>{money(row.balance)}</strong><small className="financial-overdue">{row.daysLate} dia(s)</small></div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function FinanceOverview({ days, version }: { days: string; version: number }) {
  const [data, setData] = useState<Row | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    request(`/financial/overview?days=${days}&today=${todayLocal()}`)
      .then((result) => { if (active) setData(result); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [days, version]);

  if (error) return <div className="error page-error" role="alert">{error}</div>;
  if (!data) return <div className="financial-empty" role="status">Carregando painel financeiro…</div>;
  const aging = (side: Row) => agingRows.map(([key, label]) => ({ label, amount: side.aging[key].amount, count: side.aging[key].count, alert: key.startsWith("overdue") }));

  return (
    <section className="finance-overview" aria-label="Painel financeiro">
      <div className="finance-highlights">
        <article><small>Saldo atual em contas</small><strong>{money(data.balance)}</strong></article>
        <article><small>A receber vencido</small><strong className={data.receivables.overdue > 0 ? "is-alert" : ""}>{money(data.receivables.overdue)}</strong></article>
        <article><small>A pagar vencido</small><strong className={data.payables.overdue > 0 ? "is-alert" : ""}>{money(data.payables.overdue)}</strong></article>
        <article>
          <small>Saldo projetado em 30 dias</small>
          <strong className={data.projectedBalance < 0 ? "is-alert" : ""}>{money(data.projectedBalance)}</strong>
          <span>Saldo + a receber no prazo − a pagar (com atrasados)</span>
        </article>
      </div>
      <div className="finance-grid">
        <Bars title="Contas a receber por vencimento" rows={aging(data.receivables)} empty="Nenhum valor a receber." />
        <Bars title="Contas a pagar por vencimento" rows={aging(data.payables)} empty="Nenhum valor a pagar." />
        <Bars title="Recebido por forma de pagamento" rows={data.receivedByMethod.map((row: Row) => ({ label: paymentMethodLabel[row.key] || row.key, amount: row.amount }))} empty="Sem recebimentos no período." />
        <Bars title="Despesas pagas por categoria" rows={data.paidByCategory.map((row: Row) => ({ label: row.key, amount: row.amount }))} empty="Sem despesas pagas no período." />
        <OverdueList title="Recebimentos em atraso" rows={data.receivables.overdueList} />
        <OverdueList title="Pagamentos em atraso" rows={data.payables.overdueList} />
      </div>
    </section>
  );
}
