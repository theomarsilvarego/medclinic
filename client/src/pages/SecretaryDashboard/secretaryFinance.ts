import { toCents } from "../../lib/finance";

export type SalePayment = { id: number; method: string; installments: number; amount: number; reversedAmount: number; paymentDate: string; accountName: string };
export type VisitSale = { id: number; code: string; description: string; status: string; total: number; discount: number; paid: number; balance: number; receivableId: number | null; items: { label: string; value: number }[]; payments: SalePayment[] };
export type FinanceFilter = "TODAS" | "A_FATURAR" | "EM_ABERTO" | "QUITADAS";
type VisitLike = { requests: { billingStatus: string; amount: number | null }[]; sales?: VisitSale[] };

/** Totais financeiros de um conjunto de atendimentos, calculados em centavos. */
export function financeTotals(visits: VisitLike[]) {
  let toBill = 0, billed = 0, paid = 0, open = 0, pendingRequests = 0, unpriced = 0, sales = 0;
  const methods = new Map<string, number>();
  for (const visit of visits) {
    for (const item of visit.requests) {
      if (item.billingStatus !== "A_FATURAR") continue;
      pendingRequests += 1;
      if (item.amount === null) unpriced += 1;
      else toBill += toCents(item.amount);
    }
    for (const sale of visit.sales || []) {
      sales += 1;
      billed += toCents(sale.total);
      paid += toCents(sale.paid);
      open += toCents(sale.balance);
      for (const payment of sale.payments) {
        const net = toCents(payment.amount) - toCents(payment.reversedAmount);
        if (net > 0) methods.set(payment.method, (methods.get(payment.method) || 0) + net);
      }
    }
  }
  return {
    toBill: toBill / 100, billed: billed / 100, paid: paid / 100, open: open / 100, pendingRequests, unpriced, sales,
    methods: [...methods].sort((a, b) => b[1] - a[1]).map(([method, amount]) => ({ method, amount: amount / 100 })),
  };
}

export function matchesFinanceFilter(visits: VisitLike[], filter: FinanceFilter) {
  if (filter === "TODAS") return true;
  const totals = financeTotals(visits);
  if (filter === "A_FATURAR") return totals.pendingRequests > 0;
  if (filter === "EM_ABERTO") return totals.open > 0;
  return totals.sales > 0 && totals.open === 0 && totals.pendingRequests === 0;
}

export function patientSituation(totals: ReturnType<typeof financeTotals>) {
  if (totals.open > 0) return { label: totals.paid > 0 ? "Pagamento parcial" : "Pagamento pendente", tone: "open" };
  if (totals.pendingRequests > 0) return { label: "A faturar", tone: "bill" };
  if (totals.sales > 0) return { label: "Quitado", tone: "paid" };
  return { label: "Sem cobrança", tone: "none" };
}
