import "./adminLoading.css";
import { useContext } from "react";
import { AdminContentPending } from "./adminActions";

export default function AdminLoading({ children, fullscreen = false }) {
  return (
    <div
      className={`admin-loading${fullscreen ? " admin-loading--fullscreen" : ""}`}
      role="status"
    >
      <span className="admin-loading__spinner" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function AdminInitialContent({ children, loading, label }) {
  const ancestorPending = useContext(AdminContentPending);
  return <div className="admin-initial-content" aria-busy={loading}>
    {loading && <AdminLoading>Cargando {label}…</AdminLoading>}
    <div className={loading ? "admin-initial-content__pending" : undefined} inert={loading ? "" : undefined} aria-hidden={loading || undefined}>
      <AdminContentPending.Provider value={ancestorPending || loading}>{children}</AdminContentPending.Provider>
    </div>
  </div>;
}
