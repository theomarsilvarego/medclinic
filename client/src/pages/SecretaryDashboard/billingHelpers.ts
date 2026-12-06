import type { PaymentAccount, PaymentLine, PaymentMethod } from "./BillingModal";

/** Dinheiro vai para o caixa físico; as demais formas, para uma conta não física. */
export const accountMatchesMethod = (account: PaymentAccount, method: PaymentMethod) =>
  (account.type === "CASH") === (method === "CASH");

export function preferredAccountId(accounts: PaymentAccount[], method: PaymentMethod, currentId = "") {
  const current = accounts.find((account) => String(account.id) === currentId);
  if (current && accountMatchesMethod(current, method)) return currentId;
  const match = accounts.find((account) => accountMatchesMethod(account, method));
  return match ? String(match.id) : "";
}

/** Um recebimento único e integral acompanha o total quando os itens mudam; valores digitados são preservados. */
export function followTotal(lines: PaymentLine[], previousCents: number, nextCents: number): PaymentLine[] {
  if (lines.length !== 1 || Math.round(Number(lines[0].amount) * 100) !== previousCents) return lines;
  return [{ ...lines[0], amount: (nextCents / 100).toFixed(2) }];
}
