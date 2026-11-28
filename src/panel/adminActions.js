import { createContext, createElement, useContext, useEffect, useLayoutEffect, useState } from "react";

export const AdminActions = createContext(null);
export const AdminContentPending = createContext(false);

export function useAdminRefresh(section, refresh, requested, clear, busy) {
  const actions = useContext(AdminActions);
  const handlers = actions?.handlers;
  useLayoutEffect(() => {
    if (!handlers) return;
    handlers.set(section, refresh);
    return () => handlers.delete(section);
  }, [handlers, section, refresh]);
  useEffect(() => {
    if (!requested || busy) return;
    clear(false);
    void refresh?.();
  }, [requested, busy, clear, refresh]);
}

export function AdminError(props) {
  return createElement(AdminNotice, { ...props, type: "error" });
}

export function AdminNotice({ id, section, message, type = "success" }) {
  const setErrors = useContext(AdminActions)?.setErrors;
  useEffect(() => {
    if (!message) return;
    setErrors?.((current) => {
      if (current[id]?.message === message) return current;
      return { ...current, [id]: { section, message, type, unread: true } };
    });
  }, [id, message, section, type, setErrors]);

  const loading = useContext(AdminContentPending);
  return !loading && message && createElement(FloatingNotice, { key: message, message, type });
}

function FloatingNotice({ message, type }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, []);
  return visible && createElement("div", {
    className: "admin-panel-toast",
    "data-type": type,
    role: type === "error" ? "alert" : "status",
  }, message);
}
