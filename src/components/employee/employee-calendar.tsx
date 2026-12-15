"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { ChevronLeft, ChevronRight, CalendarDays, PartyPopper, Sparkles, Gift, Info } from "lucide-react";
import { api } from "@/../convex/_generated/api";

type CalendarEvent = {
  id: string;
  type: "holiday" | "birthday" | "muhurtham";
  title: string;
  date: string;
  endDate?: string;
  subtitle?: string;
};

const pad = (value: number) => String(value).padStart(2, "0");
const dateKey = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const monthName = (year: number, month: number) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month, 1)));
const readableDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"));

const eventStyles = {
  muhurtham: { dot: "bg-violet-600", chip: "bg-violet-50 text-violet-800 border-violet-100", label: "Muhurtham", icon: Sparkles },
  birthday: { dot: "bg-pink-500", chip: "bg-pink-50 text-pink-800 border-pink-100", label: "Birthday", icon: Gift },
  holiday: { dot: "bg-emerald-600", chip: "bg-emerald-50 text-emerald-800 border-emerald-100", label: "Holiday", icon: PartyPopper },
} as const;

export function EmployeeCalendar() {
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(() => {
    const now = new Date();
    return dateKey(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const fromDate = dateKey(year, month, 1);
  const toDate = dateKey(year, month, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  const records = useQuery(api.employee.myCalendarEvents, { fromDate, toDate }) as CalendarEvent[] | undefined;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leading = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const today = (() => { const now = new Date(); return dateKey(now.getFullYear(), now.getMonth(), now.getDate()); })();

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const item of records ?? []) {
      const end = item.endDate && item.endDate > item.date ? item.endDate : item.date;
      const startDate = item.date < fromDate ? fromDate : item.date;
      const endDate = end > toDate ? toDate : end;
      for (let value = startDate; value <= endDate; ) {
        const items = map.get(value) ?? [];
        items.push(item);
        map.set(value, items);
        const next = new Date(value + "T00:00:00Z");
        next.setUTCDate(next.getUTCDate() + 1);
        value = next.toISOString().slice(0, 10);
      }
    }
    return map;
  }, [records, fromDate, toDate]);

  const selectedEvents = eventsByDate.get(selected) ?? [];
  const changeMonth = (offset: number) => {
    const next = new Date(year, month + offset, 1);
    setCursor(next);
    setSelected(dateKey(next.getFullYear(), next.getMonth(), 1));
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl bg-[#fcf9f8] px-4 pb-10 pt-5 text-[#1b1c1c] sm:px-6">
      <header className="mb-6 flex items-center justify-between">
        <a href="/employee" className="inline-flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold text-[#4a1254] hover:bg-[#f2eaf3]">
          <ChevronLeft size={19} /> Back
        </a>
        <div className="flex items-center gap-2 text-[#4a1254]"><CalendarDays size={21}/><span className="font-semibold">Orchid One</span></div>
      </header>

      <section className="mb-5">
        <p className="text-xs font-bold tracking-[0.16em] text-[#8a668f]">ORCHID FLOWERS · EMPLOYEE</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#35113d]">Calendar</h1>
        <p className="mt-1 text-sm text-[#6b626b]">Company holidays, birthdays and published Muhurtham dates.</p>
      </section>

      <section className="rounded-2xl border border-[#eee5ed] bg-white p-4 shadow-sm sm:p-5" aria-label="Monthly company calendar">
        <div className="mb-5 flex items-center justify-between">
          <div><p className="text-[11px] font-bold tracking-widest text-[#927a95]">MONTHLY VIEW</p><h2 className="mt-1 text-xl font-bold text-[#35113d]">{monthName(year, month)}</h2></div>
          <div className="flex gap-2">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="rounded-xl border border-[#eadfeb] p-2 text-[#4a1254] hover:bg-[#f8f2f8]"><ChevronLeft size={19}/></button>
            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="rounded-xl border border-[#eadfeb] p-2 text-[#4a1254] hover:bg-[#f8f2f8]"><ChevronRight size={19}/></button>
          </div>
        </div>
        <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold text-[#8a808a]">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><span key={day} className="py-2">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({length: leading}, (_, index) => <span key={"blank-"+index} aria-hidden="true" />)}
          {Array.from({length: days}, (_, index) => {
            const value = dateKey(year, month, index + 1);
            const events = eventsByDate.get(value) ?? [];
            const isSelected = selected === value;
            const isToday = value === today;
            const kinds = [...new Set(events.map(event => event.type))];
            return <button key={value} type="button" onClick={() => setSelected(value)} aria-pressed={isSelected} aria-label={readableDate(value) + (events.length ? ", " + events.length + " events" : ", no events")} className={["flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl border text-sm transition-colors sm:min-h-[68px]", isSelected ? "border-[#4a1254] bg-[#f4eaf5] text-[#35113d] ring-1 ring-[#4a1254]" : "border-transparent hover:border-[#eadfeb] hover:bg-[#faf7fa]", isToday ? "font-extrabold" : "font-medium"].join(" ")}>
              <span className={isToday ? "flex h-7 w-7 items-center justify-center rounded-full bg-[#4a1254] text-white" : ""}>{index + 1}</span>
              <span className="flex h-1.5 items-center gap-1">{kinds.map(kind=><i key={kind} className={["h-1.5 w-1.5 rounded-full", eventStyles[kind].dot].join(" ")}/>)}</span>
            </button>;
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#f0eaf0] pt-4 text-xs text-[#665c66]">
          {(["muhurtham","birthday","holiday"] as const).map(kind => <span key={kind} className="inline-flex items-center gap-2"><i className={["h-2 w-2 rounded-full",eventStyles[kind].dot].join(" ")}/>{eventStyles[kind].label}</span>)}
          <span className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-[#4a1254]" />Today</span>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-[#eee5ed] bg-white p-4 shadow-sm sm:p-5" aria-live="polite">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><p className="text-[11px] font-bold tracking-widest text-[#927a95]">SELECTED DATE</p><h2 className="mt-1 text-lg font-bold text-[#35113d]">{readableDate(selected)}</h2></div>
          <span className="rounded-full bg-[#f7f2f7] px-3 py-1 text-xs font-semibold text-[#6b4b70]">{selectedEvents.length} {selectedEvents.length === 1 ? "event" : "events"}</span>
        </div>
        {records === undefined ? <p className="py-6 text-center text-sm text-[#786f78]">Loading calendar events…</p> : selectedEvents.length ? <div className="space-y-3">
          {selectedEvents.map(event => {
            const style = eventStyles[event.type];
            const Icon = style.icon;
            return <article key={event.id} className={["flex gap-3 rounded-xl border p-3",style.chip].join(" ")}>
              <span className="mt-0.5 rounded-lg bg-white/80 p-2"><Icon size={18}/></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-bold">{event.title}</p>{event.subtitle && <p className="mt-1 text-xs opacity-80">{event.subtitle}</p>}{event.endDate && event.endDate > event.date && <p className="mt-1 text-xs opacity-80">Continues through {readableDate(event.endDate)}</p>}</div>
            </article>;
          })}
        </div> : <div className="py-7 text-center"><CalendarDays className="mx-auto text-[#b7a8b8]" size={28}/><p className="mt-2 text-sm font-semibold text-[#5f555f]">No events on this date</p><p className="mt-1 text-xs text-[#8a808a]">Choose another date to view company events.</p></div>}
      </section>
      <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-[#817681]"><Info size={15} className="mt-0.5 shrink-0"/>Birthdays show the employee’s name and calendar date only. Birth year and other personal details are never displayed.</p>
    </main>
  );
}
