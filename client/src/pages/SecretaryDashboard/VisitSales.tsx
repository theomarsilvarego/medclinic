import React from "react";
import { Wallet } from "lucide-react";
import { money } from "../../lib/app";
import { paymentMethodLabel } from "../../lib/finance";
import type { VisitSale } from "./secretaryFinance";

const shortDate = (value: string) => new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR");

export function VisitSales({ sales, onReceive }: { sales: VisitSale[]; onReceive: (sale: VisitSale) => void }) {
  if (!sales.length) return null;
  return (
    <div className="secretary-sales" aria-label="Vendas e pagamentos do atendimento">
      {sales.map((sale) => (
        <article className="secretary-sale" key={sale.id}>
          <header>
            <div>
              <strong>{sale.description}</strong>
              <small>{sale.code}{sale.discount > 0 ? ` · desconto ${money(sale.discount)}` : ""}</small>
            </div>
            <span className={`secretary-badge secretary-badge-${sale.balance > 0 ? "open" : "paid"}`}>
              {sale.balance <= 0 ? "Quitada" : sale.paid > 0 ? "Parcial" : "Pendente"}
            </span>
          </header>
          <div className="secretary-sale-progress" role="progressbar" aria-label="Percentual pago" aria-valuemin={0} aria-valuemax={100} aria-valuenow={sale.total ? Math.round(sale.paid / sale.total * 100) : 0}>
            <i style={{ width: `${sale.total ? Math.min(100, sale.paid / sale.total * 100) : 0}%` }} />
          </div>
          <dl>
            <div><dt>Total</dt><dd>{money(sale.total)}</dd></div>
            <div><dt>Recebido</dt><dd>{money(sale.paid)}</dd></div>
            <div className={sale.balance > 0 ? "is-open" : ""}><dt>Saldo</dt><dd>{money(sale.balance)}</dd></div>
          </dl>
          {sale.payments.length > 0 && (
            <ul>
              {sale.payments.map((payment) => (
                <li key={payment.id}>
                  <span>{shortDate(payment.paymentDate)} · {paymentMethodLabel[payment.method] || payment.method}{payment.method === "CREDIT_CARD" ? ` ${payment.installments}x` : ""} · {payment.accountName}</span>
                  <strong>
                    {money(payment.amount - payment.reversedAmount)}
                    {payment.reversedAmount > 0 && <small> estornado {money(payment.reversedAmount)}</small>}
                  </strong>
                </li>
              ))}
            </ul>
          )}
          {sale.balance > 0 && sale.receivableId && (
            <button type="button" className="primary secretary-receive" onClick={() => onReceive(sale)}>
              <Wallet size={15} /> Receber saldo
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
