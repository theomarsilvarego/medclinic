export const paymentMethodLabel: Record<string, string> = { PIX: "Pix", DEBIT_CARD: "Débito", CREDIT_CARD: "Crédito", CASH: "Dinheiro", BANK_TRANSFER: "Transferência", OTHER: "Outro" };
export const toCents = (value: unknown) => Math.round(Number(value || 0) * 100);
export const todayLocal = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
export const newKey = () => globalThis.crypto?.randomUUID?.() || `mc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const daysLate = (dueDate: string, today = todayLocal()) => Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${String(dueDate).slice(0, 10)}T00:00:00Z`)) / 86_400_000));
