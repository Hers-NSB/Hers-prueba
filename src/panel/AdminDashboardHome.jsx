import { Bell, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supabase, APPLICATIONS_TABLE } from "../lib/supabase";
import AdminRefresh from "./AdminRefresh";
import { AdminInitialContent } from "./AdminLoading";
import { AdminError } from "./adminActions";
import { monthRange } from "./finanzas/finance";
import { loadOverview } from "./finanzas/financeData";
import Overview from "./finanzas/Overview";
import ActiveBots from "./dropper/ActiveBots";

export default function AdminDashboardHome({ revision, notices, onDismiss, onReadAll }) {
  const [completed, setCompleted] = useState(null);
  const [botsCompleted, setBotsCompleted] = useState(null);
  const [report, setReport] = useState(null);
  const [count, setCount] = useState(null);
  const [financeError, setFinanceError] = useState("");
  const [applicationsError, setApplicationsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const range = monthRange();
    const finance = loadOverview(range, signal).then((period) => {
      if (signal.aborted) return;
      setReport({ range, data: { ...period, commissions: [] } });
      setFinanceError("");
    }).catch((error) => {
      if (!signal.aborted) setFinanceError(`Resumen financiero del mes · ${error.message}`);
    });

    async function loadCount() {
      const result = await supabase.from(APPLICATIONS_TABLE)
        .select("id", { count: "exact", head: true }).abortSignal(signal);
      if (result.error) throw result.error;
      if (signal.aborted) return;
      setCount(result.count);
      setApplicationsError("");
    }
    const applications = loadCount().catch((error) => {
      if (!signal.aborted) setApplicationsError(`Conteo de postulaciones · ${error.message}`);
    });
    void Promise.all([finance, applications]).then(() => { if (!signal.aborted) setCompleted(revision); });
    return () => controller.abort();
  }, [revision]);

  const dialog = useRef(null);
  const notifications = Object.entries(notices);
  const unread = notifications.filter(([, notice]) => notice.unread).length;
  return <AdminInitialContent loading={completed === null || botsCompleted === null} label="Inicio">
  <section className="admin-dashboard-home">
    <div className="admin-dashboard-hero">
      <div><h1>Centro de Administración <AdminRefresh busy={completed !== revision || botsCompleted !== revision} section="Centro de Administración" /></h1></div>
      <div className="admin-dashboard-hero__actions">
        <div className="admin-dashboard-hero__mark"><img src="/HERSl.jpg" alt="HERS" /></div>
        <button type="button" className="admin-notifications-button" aria-haspopup="dialog"
          aria-label={`Notificaciones (${unread} sin leer)`} onClick={() => dialog.current.showModal()}>
          <Bell size={21} aria-hidden="true" />
          {unread > 0 && <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
        </button>
      </div>
    </div>
    <AdminError id="home-finance" section="Inicio" message={financeError} />
    <AdminError id="home-applications" section="Inicio" message={applicationsError} />
    <div className="admin-dashboard-stats">
      <div className="admin-stat-card">
        <span className="admin-stat-card__label">Postulaciones</span>
        <strong>{count ?? "—"}</strong>
        <span>Registros recibidos</span>
      </div>
      <ActiveBots revision={revision} section="Inicio" onLoaded={setBotsCompleted} />
    </div>
    <div className="hf admin-month-overview">
      {report && <Overview {...report} monthly />}
    </div>
    <dialog ref={dialog} className="admin-workspace-notice" aria-labelledby="admin-notifications-title">
      <header>
        <h2 id="admin-notifications-title">Notificaciones</h2>
        <form method="dialog"><button type="submit" aria-label="Cerrar notificaciones"><X size={18} /></button></form>
      </header>
      {unread > 0 && <button type="button" className="admin-notifications-read" onClick={onReadAll}>Marcar todas como leídas</button>}
      {notifications.length ? [["error", "Errores"], ["success", "Confirmaciones"]].map(([type, label]) => {
        const entries = notifications.filter(([, notice]) => notice.type === type);
        return entries.length > 0 && <section key={type} className="admin-notifications-group">
          <h3>{label}</h3>
          <ul>{entries.map(([id, { section, message, unread }]) => <li key={id} data-unread={unread}>
            <span><strong>{section}</strong> · {message}</span>
            <button type="button" aria-label={`Descartar aviso de ${section}`} onClick={() => onDismiss(id)}>
              <X size={17} aria-hidden="true" />
            </button>
          </li>)}</ul>
        </section>;
      }) : <p>Sin notificaciones</p>}
    </dialog>
  </section>
  </AdminInitialContent>;
}
