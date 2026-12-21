"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type StatusKind = "success" | "error" | "warning" | "info";
type Notice = { id: number; kind: StatusKind; message: string };
type StatusContextValue = { notify: (kind: StatusKind, message: string) => void; success: (message: string) => void; error: (message: string) => void; warning: (message: string) => void; info: (message: string) => void };
const StatusContext = createContext<StatusContextValue | null>(null);

export function AdminStatusProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setNotices(current => current.filter(item => item.id !== id));
  }, []);
  const notify = useCallback((kind: StatusKind, message: string) => {
    const clean = message.trim();
    if (!clean) return;
    const id = ++nextId.current;
    setNotices(current => [...current.filter(item => !(item.kind === kind && item.message === clean)), { id, kind, message: clean }].slice(-4));
    if (kind !== "error") timers.current.set(id, setTimeout(() => dismiss(id), kind === "success" ? 3800 : 6500));
  }, [dismiss]);
  useEffect(() => () => { for (const timer of timers.current.values()) clearTimeout(timer); }, []);
  const value: StatusContextValue = {
    notify,
    success: message => notify("success", message),
    error: message => notify("error", message),
    warning: message => notify("warning", message),
    info: message => notify("info", message),
  };
  return <StatusContext.Provider value={value}>
    {children}
    <div className="admin-status-stack" aria-label="Operation notifications">
      {notices.map(item => {
        const Icon = item.kind === "success" ? CheckCircle2 : item.kind === "error" ? AlertCircle : Info;
        return <div key={item.id} className={"admin-status-toast " + item.kind} role={item.kind === "error" ? "alert" : "status"} aria-live={item.kind === "error" ? "assertive" : "polite"}>
          <Icon size={18} aria-hidden="true" /><span>{item.message}</span>
          <button type="button" className="icon-btn icon-btn-sm" onClick={() => dismiss(item.id)} aria-label="Dismiss notification"><X size={15} /></button>
        </div>;
      })}
    </div>
  </StatusContext.Provider>;
}

export function useAdminStatus() {
  const context = useContext(StatusContext);
  if (!context) throw new Error("useAdminStatus must be used within AdminStatusProvider.");
  return context;
}
