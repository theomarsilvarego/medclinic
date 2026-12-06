import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  CircleDollarSign,
  Eye,
  FileText,
  RefreshCw,
  Search,
} from "lucide-react";
import { API, money, request } from "../../lib/app";
import type { Row } from "../../lib/app";
import { submitAppointment } from "../../lib/appointments";
import { AppointmentModal } from "../../components/appointments/AppointmentModal";
import { BillingModal, type PaymentAccount, type PaymentLine, type PaymentMethod } from "./BillingModal";
import { followTotal, preferredAccountId } from "./billingHelpers";
import { BillingDetailsModal } from "./BillingDetailsModal";
import { RequestDetailsModal } from "./RequestDetailsModal";
import { VisitSales } from "./VisitSales";
import { ReceiveBalanceModal } from "./ReceiveBalanceModal";
import { financeTotals, matchesFinanceFilter, patientSituation, type FinanceFilter, type VisitSale } from "./secretaryFinance";
import { paymentMethodLabel } from "../../lib/finance";
import "./SecretaryDashboard.css";

type RequestItem = {
  id: number;
  kind: "EXAME" | "ULTRASSOM" | "INJETAVEL" | "PROCEDIMENTO" | "CONSULTA";
  category: string;
  title: string;
  code: string | null;
  requestedAt: string;
  amount: number | null;
  procedureId?: number | null;
  procedureName?: string | null;
  procedureValue?: number | null;
  injectableId?: number | null;
  injectableType?: string | null;
  billingStatus: "A_FATURAR" | "FATURADO" | "NAO_APLICAVEL";
  schedulingStatus: "NAO_AGENDADO" | "AGENDADO";
  items: { label: string; value: number | null }[];
  pdfPath: string | null;
};
type Visit = {
  id: number;
  date: string;
  time: string;
  patient: { id: number; fullName: string };
  insurance: { id: number; name: string };
  doctor: { id: number; fullName: string };
  requests: RequestItem[];
  sales?: VisitSale[];
};
type PatientSummary = {
  id: number;
  fullName: string;
  visits: Visit[];
  requests: RequestItem[];
  total: number;
  unpriced: number;
};

function dateLabel(value: string) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}

function requestKindLabel(kind: RequestItem["kind"]) {
  return {
    EXAME: "Exame",
    ULTRASSOM: "Ultrassom",
    INJETAVEL: "Injetável",
    PROCEDIMENTO: "Procedimento",
    CONSULTA: "Consulta particular",
  }[kind];
}
function billingStatusLabel(status: RequestItem["billingStatus"]) {
  if (status === "FATURADO") return "Faturado";
  if (status === "NAO_APLICAVEL") return "Sem cobrança";
  return "A faturar";
}
function schedulingStatusLabel(
  status: RequestItem["schedulingStatus"],
  billingStatus: RequestItem["billingStatus"],
) {
  if (billingStatus === "NAO_APLICAVEL") return "Sem agendamento";
  return status === "AGENDADO" ? "Agendado" : "Não agendado";
}
function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function newPaymentLine(amountCents: number, accountId: string, paymentDate: string): PaymentLine {
  return {
    id: `payment-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    method: "PIX",
    amount: (amountCents / 100).toFixed(2),
    paymentDate,
    accountId,
    installments: 1,
  };
}
export function SecretaryDashboard() {
  const today = localDate(new Date());
  const [visits, setVisits] = useState<Visit[]>([]);
  const [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [financeFilter, setFinanceFilter] = useState<FinanceFilter>("TODAS");
  const [receiving, setReceiving] = useState<{ sale: VisitSale; patient: string } | null>(null);
  const [billing, setBilling] = useState<{
    patient: PatientSummary;
    item: RequestItem;
  } | null>(null);
  const [viewing, setViewing] = useState<{
    patient: string;
    item: RequestItem;
  } | null>(null);
  const [selectedRequests, setSelectedRequests] = useState<string[]>([]);
  const [billingSelected, setBillingSelected] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(false);
  const [appointmentDraft, setAppointmentDraft] = useState<Row | null>(null);
  const [appointmentMeta, setAppointmentMeta] = useState<any>(null);
  const [appointmentSaving, setAppointmentSaving] = useState(false);
  const [scheduleSuccess, setScheduleSuccess] = useState("");
  const [billingItemKeys, setBillingItemKeys] = useState<string[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>([]);
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [accountsLoading, setAccountsLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await request(
        `/secretary/dashboard/attended-patients?date=${encodeURIComponent(date)}`,
      );
      setVisits(data || []);
    } catch (cause: any) {
      setError(cause.message || "Não foi possível carregar os atendimentos.");
    } finally {
      setLoading(false);
    }
  }

  async function openAppointment(patient: PatientSummary, visit: Visit, item?: RequestItem) {
    setError("");
    setScheduleSuccess("");
    try {
      const metadata = await request("/appointments/meta");
      const selectedPatient = (metadata.patients || []).find(
        (item: Row) => Number(item.id) === Number(patient.id),
      );
      if (!selectedPatient)
        throw new Error("Não foi possível carregar o cadastro da paciente.");

      const insuranceId = visit.insurance?.id || selectedPatient.insuranceCode;
      const insurances = metadata.insurances || [];
      const hasVisitInsurance = insurances.some(
        (item: Row) => Number(item.id) === Number(insuranceId),
      );
      const modalInsurances =
        insuranceId && !hasVisitInsurance && visit.insurance?.name
          ? [...insurances, { ...visit.insurance, active: false, fromAttendedVisit: true }]
          : insurances;
      const doctor = (metadata.doctors || []).find(
        (candidate: Row) => Number(candidate.id) === Number(visit.doctor?.id),
      ) || (metadata.doctors || []).find(
        (candidate: Row) => candidate.fullName === visit.doctor?.fullName,
      );
      const isProcedure = item?.kind === "PROCEDIMENTO";
      const isInjectable = item?.kind === "INJETAVEL";
      const requestedProcedureId = Number(item?.procedureId || 0);
      const procedures = metadata.procedures || [];
      const modalProcedures =
        isProcedure && requestedProcedureId &&
        !procedures.some((procedure: Row) => Number(procedure.id) === requestedProcedureId)
          ? [...procedures, {
              id: requestedProcedureId,
              name: item?.procedureName || item?.title,
              value: item?.procedureValue ?? item?.amount ?? 0,
            }]
          : procedures;

      setAppointmentMeta({
        ...metadata,
        insurances: modalInsurances,
        procedures: modalProcedures,
      });
      setAppointmentDraft({
        appointmentDate: today,
        scheduledTime: "08:00",
        status: "AGENDADO",
        itemType: isProcedure
          ? "PROCEDIMENTO"
          : isInjectable
            ? "INJETAVEL"
            : "ATENDIMENTO",
        patientId: selectedPatient.id,
        doctorId: doctor?.id ? String(doctor.id) : "",
        insuranceId: insuranceId ? String(insuranceId) : "",
        procedureId: isProcedure && requestedProcedureId ? String(requestedProcedureId) : "",
        injectableId: isInjectable && item?.injectableId ? String(item.injectableId) : "",
        injectableType: isInjectable ? item?.injectableType || "" : "",
        requestKind: item?.kind || null,
        requestId: item?.id || null,
      });
    } catch (cause: any) {
      setError(cause.message || "Não foi possível abrir o novo agendamento.");
    }
  }

  async function saveAppointment(data: Row) {
    setAppointmentSaving(true);
    setError("");
    setScheduleSuccess("");
    try {
      await submitAppointment(data);
      const patientName = appointmentMeta?.patients?.find(
        (item: Row) => Number(item.id) === Number(data.patientId),
      )?.fullName;
      setScheduleSuccess(
        `Agendamento de ${patientName || "paciente"} criado para ${dateLabel(String(data.appointmentDate))} às ${data.scheduledTime}.`,
      );
      setAppointmentDraft(null);
      setAppointmentMeta(null);
      await load();
    } catch (cause: any) {
      setError(cause.message || "Não foi possível salvar o agendamento.");
    } finally {
      setAppointmentSaving(false);
    }
  }

  useEffect(() => {
    void load();
  }, [date]);
  useEffect(() => {
    setSelectedRequests([]);
  }, [date]);

  const patients = useMemo(() => {
    const grouped = new Map<number, PatientSummary>();
    visits.forEach((visit) => {
      const patientId = Number(visit.patient?.id);
      if (!patientId) return;
      let summary = grouped.get(patientId);
      if (!summary) {
        summary = {
          id: patientId,
          fullName: visit.patient.fullName,
          visits: [],
          requests: [],
          total: 0,
          unpriced: 0,
        };
        grouped.set(patientId, summary);
      }
      summary.visits.push(visit);
      visit.requests.forEach((item) => {
        summary.requests.push(item);
        if (item.amount === null || !Number.isFinite(Number(item.amount)))
          summary.unpriced += 1;
        else summary.total += Number(item.amount);
      });
    });
    return [...grouped.values()].filter((patient) => patient.requests.length > 0);
  }, [visits]);

  const filteredPatients = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pt-BR");
    return patients.filter((patient) =>
      patient.fullName.toLocaleLowerCase("pt-BR").includes(query) &&
      matchesFinanceFilter(patient.visits, financeFilter),
    );
  }, [patients, search, financeFilter]);

  const dayTotals = useMemo(() => financeTotals(visits), [visits]);
  const totalRequests = visits.reduce((sum, visit) => sum + visit.requests.length, 0);
  const dayLabel = date === today ? "hoje" : `em ${dateLabel(date)}`;
  const selectedItems = useMemo(
    () =>
      visits
        .flatMap((visit) => visit.requests)
        .filter(
          (item) =>
            item.billingStatus === "A_FATURAR" &&
            selectedRequests.includes(`${item.kind}:${item.id}`),
        ),
    [selectedRequests, visits],
  );
  const selectedTotal = selectedItems.reduce(
    (sum, item) => sum + (item.amount === null ? 0 : Number(item.amount) || 0),
    0,
  );
  const billingVisit = visits.find((visit) => visit.requests.some((item) => selectedItems.includes(item)));
  // Itens desmarcados continuam na lista do modal para poderem ser marcados de novo.
  const billingItems = selectedItems;
  const billableItems = billingItems.filter(
    (item) =>
      billingItemKeys.includes(requestKey(item)) &&
      item.amount !== null &&
      Number.isFinite(Number(item.amount)) &&
      Number(item.amount) > 0,
  );
  const billingSubtotalCents = billableItems.reduce(
    (sum, item) => sum + Math.round(Number(item.amount) * 100),
    0,
  );
  const billingSubtotal = billingSubtotalCents / 100;
  const singlePayment = paymentLines.length === 1 ? paymentLines[0] : null;
  const discountMethodAllowed = singlePayment?.method === "PIX" || singlePayment?.method === "CASH";
  const candidateDiscountCents = Math.round(billingSubtotalCents * 0.05);
  const paymentMatchesDiscountedTotal = Boolean(singlePayment && Math.round(Number(singlePayment.amount) * 100) === billingSubtotalCents - candidateDiscountCents);
  const billingDiscountCents = discountEnabled && discountMethodAllowed && paymentMatchesDiscountedTotal ? candidateDiscountCents : 0;
  const billingDiscount = billingDiscountCents / 100;
  const billingTotalCents = billingSubtotalCents - billingDiscountCents;
  const billingTotal = billingTotalCents / 100;
  const paymentsTotalCents = paymentLines.reduce((sum, line) => {
    const amount = Number(line.amount);
    return sum + (Number.isFinite(amount) ? Math.round(amount * 100) : 0);
  }, 0);
  const paymentsTotal = paymentsTotalCents / 100;
  const paymentsOverTotal = paymentsTotalCents > billingTotalCents;
  const paymentLinesValid = paymentLines.every((line) => {
    const amountCents = Math.round(Number(line.amount) * 100);
    return Number.isInteger(amountCents) && amountCents > 0 && Boolean(line.paymentDate) && Number(line.accountId) > 0;
  });
  const discountEligible = Boolean(
    singlePayment &&
    discountMethodAllowed &&
    Math.round(Number(singlePayment.amount) * 100) === billingTotalCents,
  );
  function requestKey(item: RequestItem) {
    return `${item.kind}:${item.id}`;
  }
  function toggleRequest(item: RequestItem) {
    if (item.billingStatus !== "A_FATURAR") return;
    const key = requestKey(item);
    setSelectedRequests((current) =>
      current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key],
    );
  }
  function selectVisitPending(visit: Visit) {
    const keys = visit.requests
      .filter((item) => item.billingStatus === "A_FATURAR" && Number(item.amount) > 0)
      .map(requestKey);
    // Cada faturamento com pagamento pertence a um único atendimento.
    setSelectedRequests(keys);
  }
  async function openBillingModal() {
    if (!selectedItems.length) return;
    const selectedVisitIds = visits
      .filter((visit) => visit.requests.some((item) => selectedRequests.includes(requestKey(item)) && item.billingStatus === "A_FATURAR"))
      .map((visit) => visit.id);
    if (new Set(selectedVisitIds).size !== 1) {
      setError("Para vincular corretamente pagamentos e caixa, fature solicitações de um único atendimento por vez.");
      return;
    }
    setError("");
    setBillingItemKeys(selectedItems.map(requestKey));
    setDiscountEnabled(false);
    setPaymentAccounts([]);
    setAccountsLoading(true);
    const initialAmountCents = selectedItems.reduce((sum, item) => {
      const amount = Number(item.amount);
      return item.amount !== null && Number.isFinite(amount) && amount > 0 ? sum + Math.round(amount * 100) : sum;
    }, 0);
    setPaymentLines([newPaymentLine(initialAmountCents, "", localDate(new Date()))]);
    setBillingModalOpen(true);
    try {
      const accounts: PaymentAccount[] = await request("/secretary/dashboard/payment-accounts");
      setPaymentAccounts(accounts || []);
      setPaymentLines((current) => current.map((line) => line.accountId ? line : { ...line, accountId: preferredAccountId(accounts || [], line.method) }));
    } catch (cause: any) {
      setError(cause.message || "Não foi possível carregar as contas financeiras para recebimento.");
    } finally {
      setAccountsLoading(false);
    }
  }

  function updatePaymentLine(id: string, patch: Partial<PaymentLine>) {
    const currentLine = paymentLines.find((line) => line.id === id);
    if (!currentLine) return;
    const nextMethod = patch.method || currentLine.method;
    if (patch.method) patch = { ...patch, installments: 1, accountId: preferredAccountId(paymentAccounts, patch.method, currentLine.accountId) };
    const methodRemovesDiscount = nextMethod !== "PIX" && nextMethod !== "CASH";
    const currentLineIsFull = Math.round(Number(currentLine.amount) * 100) === billingTotalCents;
    const changedAmountIsFull = patch.amount === undefined || Math.round(Number(patch.amount) * 100) === billingTotalCents;
    const shouldDisableDiscount = discountEnabled && (paymentLines.length !== 1 || methodRemovesDiscount || !changedAmountIsFull);
    if (shouldDisableDiscount) {
      setDiscountEnabled(false);
      const restoreGrossAmount = methodRemovesDiscount && currentLineIsFull;
      setPaymentLines((current) => current.map((line) => line.id === id
        ? { ...line, ...patch, ...(restoreGrossAmount ? { amount: billingSubtotal.toFixed(2) } : {}) }
        : line));
      return;
    }
    setPaymentLines((current) => current.map((line) => line.id === id ? { ...line, ...patch } : line));
  }

  function addPaymentLine(method: PaymentMethod) {
    // Ao dividir um pagamento com desconto, o desconto cai e o total volta ao valor cheio.
    const total = discountEnabled ? billingSubtotalCents : billingTotalCents;
    setDiscountEnabled(false);
    setPaymentLines((current) => {
      if (current.length >= 30) return current;
      const lines = discountEnabled ? followTotal(current, billingTotalCents, billingSubtotalCents) : current;
      const informed = lines.reduce((sum, line) => sum + (Math.round(Number(line.amount) * 100) || 0), 0);
      const line = newPaymentLine(Math.max(0, total - informed), preferredAccountId(paymentAccounts, method), localDate(new Date()));
      return [...lines, { ...line, method, amount: total > informed ? line.amount : "" }];
    });
  }

  function toggleItem(key: string) {
    const keys = billingItemKeys.includes(key) ? billingItemKeys.filter((value) => value !== key) : [...billingItemKeys, key];
    const nextCents = selectedItems
      .filter((item) => keys.includes(requestKey(item)) && Number(item.amount) > 0)
      .reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0);
    setBillingItemKeys(keys);
    setPaymentLines((current) => followTotal(current, billingTotalCents, nextCents));
    setDiscountEnabled(false);
  }

  function removePaymentLine(id: string) {
    setPaymentLines((current) => current.filter((line) => line.id !== id));
    if (discountEnabled) setDiscountEnabled(false);
  }

  function toggleDiscount(enabled: boolean) {
    if (enabled) {
      const line = paymentLines.length === 1 ? paymentLines[0] : null;
      if (!line || (line.method !== "PIX" && line.method !== "CASH") || Math.round(Number(line.amount) * 100) !== billingSubtotalCents) return;
      setDiscountEnabled(true);
      setPaymentLines((current) => current.map((item) => item.id === line.id ? { ...item, amount: ((billingSubtotalCents - Math.round(billingSubtotalCents * 0.05)) / 100).toFixed(2) } : item));
      return;
    }
    const line = paymentLines.length === 1 ? paymentLines[0] : null;
    const restoreGrossAmount = line && Math.round(Number(line.amount) * 100) === billingTotalCents;
    setDiscountEnabled(false);
    if (restoreGrossAmount) setPaymentLines((current) => current.map((item) => item.id === line!.id ? { ...item, amount: billingSubtotal.toFixed(2) } : item));
  }

  async function confirmBilling() {
    if (!billableItems.length) return;
    if (!paymentLinesValid) {
      setError("Preencha valor, data e conta financeira para cada recebimento.");
      return;
    }
    if (paymentsOverTotal) {
      setError("A soma dos pagamentos não pode exceder o total da venda.");
      return;
    }
    if (discountEnabled && (!discountEligible || paymentLines.length !== 1 || paymentsTotalCents !== billingTotalCents)) {
      setError("O desconto de 5% exige pagamento integral em uma única linha via Pix ou dinheiro.");
      return;
    }
    setBillingSelected(true);
    setError("");
    try {
      await request("/secretary/dashboard/billing", {
        method: "POST",
        body: JSON.stringify({
          items: billableItems.map(({ kind, id }) => ({ kind, id })),
          payments: paymentLines.map((line) => ({
            amount: Math.round(Number(line.amount) * 100) / 100,
            accountId: Number(line.accountId),
            paymentDate: line.paymentDate,
            method: line.method,
            installments: line.method === "CREDIT_CARD" ? line.installments : 1,
          })),
          discountPercent: billingDiscount ? 5 : 0,
        }),
      });
      const billedKeys = new Set(billableItems.map(requestKey));
      setSelectedRequests((current) =>
        current.filter((key) => !billedKeys.has(key)),
      );
      setBillingModalOpen(false);
      await load();
    } catch (cause: any) {
      setError(cause.message || "Não foi possível faturar as solicitações.");
    } finally {
      setBillingSelected(false);
    }
  }

  async function openPdfOrDetails(patient: string, item: RequestItem) {
    if (!item.pdfPath) {
      setViewing({ patient, item });
      return;
    }
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setError("Permita a abertura de janelas pop-up para visualizar o PDF.");
      return;
    }
    popup.opener = null;
    try {
      const token = localStorage.getItem("medclinic_token");
      const response = await fetch(`${API}${item.pdfPath}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || "Não foi possível abrir o PDF.");
      }
      const fileUrl = URL.createObjectURL(await response.blob());
      popup.location.href = fileUrl;
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
    } catch (cause: any) {
      popup.close();
      setError(cause.message || "Não foi possível abrir o PDF.");
    }
  }

  return (
    <>
      <div className="page-heading secretary-dashboard-heading">
        <div>
          <p className="eyebrow">GESTÃO CLÍNICA</p>
          <h1>Pacientes atendidas</h1>
          <p className="muted">
            Cobranças e pagamentos dos atendimentos finalizados {dayLabel}.
          </p>
        </div>
        <div className="secretary-heading-actions">
          <label className="secretary-date-picker">
            <Calendar size={16} aria-hidden="true" />
            <span>Dia</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value || today)}
              aria-label="Selecionar dia dos pacientes atendidos"
            />
          </label>
          {date !== today && (
            <button
              className="secondary secretary-today-button"
              type="button"
              onClick={() => setDate(today)}
            >
              Hoje
            </button>
          )}
          <button
            className="secondary secretary-refresh"
            type="button"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "secretary-spinning" : ""}
            />
            Atualizar
          </button>
        </div>
      </div>

      {error && !appointmentDraft && !billingModalOpen && (
        <div className="error page-error" role="alert">
          {error}
        </div>
      )}
      {scheduleSuccess && (
        <div className="success page-success" role="status">
          {scheduleSuccess}
        </div>
      )}

      <div
        className="secretary-summary-grid secretary-summary-finance"
        aria-label="Resumo financeiro dos atendimentos"
      >
        <article className="secretary-summary-card">
          <span>Pacientes atendidas {dayLabel}</span>
          <strong>{patients.length}</strong>
          <small>{totalRequests} solicitação(ões)</small>
        </article>
        <article className="secretary-summary-card secretary-summary-total">
          <span>A faturar</span>
          <strong>{money(dayTotals.toBill)}</strong>
          <small>
            {dayTotals.pendingRequests} pendente(s)
            {dayTotals.unpriced > 0 ? ` · ${dayTotals.unpriced} sem preço` : ""}
          </small>
        </article>
        <article className="secretary-summary-card">
          <span>Faturado</span>
          <strong>{money(dayTotals.billed)}</strong>
          <small>{dayTotals.sales} venda(s)</small>
        </article>
        <article className="secretary-summary-card">
          <span>Recebido</span>
          <strong className="is-paid">{money(dayTotals.paid)}</strong>
        </article>
        <article className="secretary-summary-card">
          <span>Saldo em aberto</span>
          <strong className="is-open">{money(dayTotals.open)}</strong>
        </article>
      </div>

      {dayTotals.methods.length > 0 && (
        <div className="secretary-methods" aria-label="Recebimentos por forma de pagamento">
          Recebido por forma:
          {dayTotals.methods.map(({ method, amount }) => (
            <span key={method}>{paymentMethodLabel[method] || method}<strong>{money(amount)}</strong></span>
          ))}
        </div>
      )}

      <div className="secretary-list-toolbar">
        <label className="secretary-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar paciente pelo nome"
            aria-label="Buscar paciente pelo nome"
          />
        </label>
        <div className="secretary-filters" role="group" aria-label="Filtrar por situação financeira">
          {([["TODAS", "Todas"], ["A_FATURAR", "A faturar"], ["EM_ABERTO", "Saldo em aberto"], ["QUITADAS", "Quitadas"]] as [FinanceFilter, string][]).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={financeFilter === value} onClick={() => setFinanceFilter(value)}>
              {label} ({patients.filter((patient) => matchesFinanceFilter(patient.visits, value)).length})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="secretary-state-card" role="status">
          Carregando atendimentos…
        </div>
      ) : filteredPatients.length === 0 ? (
        <div className="secretary-state-card">
          {search || financeFilter !== "TODAS"
            ? "Nenhuma paciente encontrada para esta busca ou filtro."
            : `Não há atendimentos finalizados ${dayLabel}.`}
        </div>
      ) : (
        <div className="secretary-patient-list">
          {filteredPatients.map((patient) => {
            const totals = financeTotals(patient.visits);
            const situation = patientSituation(totals);
            return (
            <article className="secretary-patient-card" key={patient.id}>
              <header className="secretary-patient-header">
                <div>
                  <span className="secretary-section-kicker">PACIENTE</span>
                  <h2>
                    {patient.fullName}
                    <span className={`secretary-badge secretary-badge-${situation.tone}`}>{situation.label}</span>
                  </h2>
                  <p>
                    Atendimento finalizado ·{" "}
                    {patient.visits[0]?.insurance?.name ||
                      "Convênio não informado"}
                  </p>
                </div>
                <div className="secretary-patient-figures">
                  <div><span>A faturar</span><strong>{money(totals.toBill)}</strong></div>
                  <div className="is-paid"><span>Recebido</span><strong>{money(totals.paid)}</strong></div>
                  <div className={totals.open > 0 ? "is-open" : ""}><span>Em aberto</span><strong>{money(totals.open)}</strong></div>
                </div>
              </header>

              <div className="secretary-visits">
                {patient.visits.map((visit) => (
                  <section className="secretary-visit" key={visit.id}>
                    <div className="secretary-visit-heading">
                      <span>{String(visit.time || "").slice(0, 5)} · {visit.doctor?.fullName}</span>
                      {visit.requests.some((item) => item.billingStatus === "A_FATURAR" && Number(item.amount) > 0) && (
                        <button type="button" className="secretary-link" onClick={() => selectVisitPending(visit)}>
                          Selecionar pendentes
                        </button>
                      )}
                    </div>
                    {visit.requests.length === 0 ? (
                      <p className="secretary-empty-request">
                        Nenhuma solicitação registrada neste atendimento.
                      </p>
                    ) : (
                      <div className="secretary-request-table">
                        {visit.requests.map((item) => (
                          <div
                            className="secretary-request-row"
                            key={`${item.kind}-${item.id}`}
                          >
                            <label className="secretary-request-check">
                              <input
                                type="checkbox"
                                disabled={item.billingStatus !== "A_FATURAR"}
                                checked={selectedRequests.includes(
                                  requestKey(item),
                                )}
                                onChange={() => toggleRequest(item)}
                                aria-label={`Selecionar ${item.title} para faturamento`}
                              />
                            </label>
                            <div className="secretary-request-copy">
                              <div className="secretary-request-labels">
                                <span
                                  className={`secretary-request-tag secretary-tag-${item.kind.toLowerCase()}`}
                                >
                                  {item.category}
                                </span>
                                {item.code && (
                                  <span className="secretary-request-code">
                                    {item.code}
                                  </span>
                                )}
                              </div>
                              <strong>{item.title}</strong>
                            </div>
                            <span className="secretary-request-value">
                              {item.amount === null
                                ? "Preço não vinculado"
                                : money(item.amount)}
                            </span>
                            <span
                              className={`secretary-request-status secretary-billing-${item.billingStatus.toLowerCase()}`}
                            >
                              {billingStatusLabel(item.billingStatus)}
                            </span>
                            <span
                              className={`secretary-request-status secretary-scheduling-${item.schedulingStatus.toLowerCase()}`}
                            >
                              {schedulingStatusLabel(item.schedulingStatus, item.billingStatus)}
                            </span>
                            <div
                              className="secretary-request-actions"
                              aria-label={`Ações para ${item.title}`}
                            >
                              <button
                                type="button"
                                title="Abrir resumo de cobrança"
                                aria-label={`Abrir resumo de cobrança de ${item.title} para ${patient.fullName}`}
                                disabled={item.billingStatus !== "A_FATURAR"}
                                onClick={() => setBilling({ patient, item })}
                              >
                                <CircleDollarSign size={17} />
                              </button>
                              <button
                                type="button"
                                title={
                                  item.pdfPath
                                    ? "Visualizar PDF"
                                    : "Visualizar detalhes"
                                }
                                aria-label={`Visualizar solicitação ${item.title} de ${patient.fullName}`}
                                onClick={() =>
                                  void openPdfOrDetails(patient.fullName, item)
                                }
                              >
                                {item.pdfPath ? (
                                  <FileText size={17} />
                                ) : (
                                  <Eye size={17} />
                                )}
                              </button>
                              <button
                                type="button"
                                title="Abrir novo agendamento"
                                aria-label={`Abrir novo agendamento para ${patient.fullName}`}
                                disabled={
                                  item.billingStatus === "NAO_APLICAVEL" ||
                                  item.kind === "CONSULTA"
                                }
                                onClick={() => void openAppointment(patient, visit, item)}
                              >
                                <CalendarPlus size={17} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <VisitSales sales={visit.sales || []} onReceive={(sale) => { setScheduleSuccess(""); setReceiving({ sale, patient: patient.fullName }); }} />
                  </section>
                ))}
              </div>
            </article>
            );
          })}
        </div>
      )}
      {selectedItems.length > 0 && (
        <div
          className="secretary-bulk-bar"
          role="region"
          aria-label="Ações em lote"
        >
          <div>
            <strong>{selectedItems.length} selecionada(s)</strong>
            <span>Total: {money(selectedTotal)}</span>
          </div>
          <button
            type="button"
            className="primary"
            onClick={openBillingModal}
            disabled={billingSelected || selectedItems.length === 0}
          >
            Faturar selecionadas
          </button>
        </div>
      )}

      {billingModalOpen && (
        <BillingModal
          patientName={billingVisit?.patient.fullName || ""}
          visitLabel={billingVisit ? `${dateLabel(billingVisit.date)} às ${String(billingVisit.time || "").slice(0, 5)} · ${billingVisit.doctor?.fullName || ""}` : ""}
          error={error}
          accountsLoading={accountsLoading}
          billingItems={billingItems}
          billingItemKeys={billingItemKeys}
          toggleItem={toggleItem}
          billingSelected={billingSelected}
          paymentLines={paymentLines}
          paymentAccounts={paymentAccounts}
          updatePaymentLine={updatePaymentLine}
          addPaymentLine={addPaymentLine}
          removePaymentLine={removePaymentLine}
          discountEnabled={discountEnabled}
          toggleDiscount={toggleDiscount}
          discountEligible={discountEligible}
          billableItems={billableItems}
          billingSubtotal={billingSubtotal}
          billingDiscount={billingDiscount}
          billingTotal={billingTotal}
          paymentsTotal={paymentsTotal}
          paymentsOverTotal={paymentsOverTotal}
          paymentLinesValid={paymentLinesValid}
          confirmBilling={confirmBilling}
          close={() => { setError(""); setBillingModalOpen(false); }}
        />
      )}
      {receiving && (
        <ReceiveBalanceModal
          sale={receiving.sale}
          patient={receiving.patient}
          close={() => setReceiving(null)}
          onSaved={(message) => { setReceiving(null); void load().then(() => setScheduleSuccess(message)); }}
        />
      )}
      {billing && <BillingDetailsModal billing={billing} close={() => setBilling(null)} />}
      {viewing && <RequestDetailsModal viewing={viewing} close={() => setViewing(null)} />}
      {appointmentDraft && appointmentMeta && (
        <AppointmentModal
          initial={appointmentDraft}
          meta={appointmentMeta}
          date={String(appointmentDraft.appointmentDate || date)}
          onClose={() => {
            setError("");
            setAppointmentDraft(null);
            setAppointmentMeta(null);
          }}
          onSave={saveAppointment}
          saving={appointmentSaving}
          saveError={error}
        />
      )}
    </>
  );
}
