// Cálculos puros do painel financeiro (valores sempre em centavos).

export type OpenTitle = { dueDate: string; balanceCents: number };
export type AgingKey = "overdue60" | "overdue30" | "overdue" | "today" | "next7" | "next30" | "later";
export type AgingBucket = { count: number; amountCents: number };

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY);

export function agingKey(dueDate: string, today: string): AgingKey {
  const days = daysBetween(today, dueDate);
  if (days < -60) return "overdue60";
  if (days < -30) return "overdue30";
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 7) return "next7";
  if (days <= 30) return "next30";
  return "later";
}

export function aging(titles: OpenTitle[], today: string): Record<AgingKey, AgingBucket> {
  const result = Object.fromEntries(
    (["overdue60", "overdue30", "overdue", "today", "next7", "next30", "later"] as AgingKey[])
      .map((key) => [key, { count: 0, amountCents: 0 }]),
  ) as Record<AgingKey, AgingBucket>;
  for (const title of titles) {
    if (title.balanceCents <= 0) continue;
    const bucket = result[agingKey(title.dueDate, today)];
    bucket.count += 1;
    bucket.amountCents += title.balanceCents;
  }
  return result;
}

/** Saldo em atraso e saldo que vence entre hoje e os próximos `horizon` dias. */
export function dueTotals(titles: OpenTitle[], today: string, horizon = 30) {
  let overdueCents = 0;
  let upcomingCents = 0;
  for (const title of titles) {
    if (title.balanceCents <= 0) continue;
    const days = daysBetween(today, title.dueDate);
    if (days < 0) overdueCents += title.balanceCents;
    else if (days <= horizon) upcomingCents += title.balanceCents;
  }
  return { overdueCents, upcomingCents };
}

/** Estornos abatem a operação original, em vez de inflar o lado oposto do caixa. */
export function cashTotals(movements: { type: string; amountCents: number }[]) {
  let inCents = 0;
  let outCents = 0;
  for (const { type, amountCents } of movements) {
    if (type === "ENTRADA") inCents += amountCents;
    else if (type === "ESTORNO_SAIDA") inCents -= amountCents;
    else if (type === "SAIDA") outCents += amountCents;
    else if (type === "ESTORNO_ENTRADA") outCents -= amountCents;
  }
  return { inCents, outCents };
}
