"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { ChevronLeft, ChevronRight, CalendarDays, PartyPopper, Sparkles, Gift, Info } from "lucide-react";
import { api } from "@/../convex/_generated/api";
import { indiaDateParts } from "@/lib/timezone";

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
  muhurtham: { dot: "ec-event-dot--muhurtham", chip: "ec-event-card--muhurtham", label: "Muhurtham", icon: Sparkles },
  birthday: { dot: "ec-event-dot--birthday", chip: "ec-event-card--birthday", label: "Birthday", icon: Gift },
  holiday: { dot: "ec-event-dot--holiday", chip: "ec-event-card--holiday", label: "Holiday", icon: PartyPopper },
} as const;

export function EmployeeCalendar() {
  const [cursor, setCursor] = useState(() => { const now = indiaDateParts(); return new Date(Date.UTC(now.year, now.month - 1, 1)); });
  const [selected, setSelected] = useState(() => { const now = indiaDateParts(); return dateKey(now.year, now.month - 1, now.day); });
  const year = cursor.getUTCFullYear();
  const month = cursor.getUTCMonth();
  const fromDate = dateKey(year, month, 1);
  const toDate = dateKey(year, month, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  const records = useQuery(api.employee.myCalendarEvents, { fromDate, toDate }) as CalendarEvent[] | undefined;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leading = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const todayParts = indiaDateParts();
  const today = dateKey(todayParts.year, todayParts.month - 1, todayParts.day);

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
    const next = new Date(Date.UTC(year, month + offset, 1));
    setCursor(next);
    setSelected(dateKey(next.getUTCFullYear(), next.getUTCMonth(), 1));
  };

  return (
    <main className="ec-page">
      <header className="ec-header">
        <a href="/employee" className="ec-back"><ChevronLeft size={19} /> Back</a>
        <div className="ec-brand"><CalendarDays size={21} /><span>Orchid One</span></div>
      </header>

      <section className="ec-intro">
        <p className="ec-eyebrow">ORCHID FLOWERS · EMPLOYEE</p>
        <h1>Calendar</h1>
        <p className="ec-description">Company holidays, birthdays and published Muhurtham dates.</p>
      </section>

      <section className="ec-calendar-card" aria-label="Monthly company calendar">
        <div className="ec-month-heading">
          <div><p className="ec-month-eyebrow">MONTHLY VIEW</p><h2>{monthName(year, month)}</h2></div>
          <div className="ec-month-actions">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="ec-nav-button"><ChevronLeft size={19}/></button>
            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="ec-nav-button"><ChevronRight size={19}/></button>
          </div>
        </div>

        <div className="ec-weekdays" aria-hidden="true">
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><span key={day}>{day}</span>)}
        </div>
        <div className="ec-days-grid">
          {Array.from({length: leading}, (_, index) => <span key={"blank-"+index} className="ec-day-placeholder" aria-hidden="true" />)}
          {Array.from({length: days}, (_, index) => {
            const value = dateKey(year, month, index + 1);
            const events = eventsByDate.get(value) ?? [];
            const isSelected = selected === value;
            const isToday = value === today;
            const kinds = [...new Set(events.map(event => event.type))];
            return <button key={value} type="button" onClick={() => setSelected(value)} aria-pressed={isSelected} aria-label={readableDate(value) + (events.length ? ", " + events.length + " events" : ", no events")} className={["ec-day", isSelected ? "is-selected" : "", isToday ? "is-today" : ""].filter(Boolean).join(" ")}>
              <span className="ec-day-number">{index + 1}</span>
              <span className="ec-day-dots">{kinds.map(kind=><i key={kind} className={`ec-event-dot ${eventStyles[kind].dot}`}/>)}</span>
            </button>;
          })}
        </div>

        <div className="ec-legend">
          {(["muhurtham","birthday","holiday"] as const).map(kind => <span key={kind} className="ec-legend-item"><i className={`ec-event-dot ${eventStyles[kind].dot}`}/>{eventStyles[kind].label}</span>)}
          <span className="ec-legend-item"><i className="ec-today-key" />Today</span>
        </div>
      </section>

      <section className="ec-selected-card" aria-live="polite">
        <div className="ec-selected-heading">
          <div><p className="ec-section-eyebrow">SELECTED DATE</p><h2>{readableDate(selected)}</h2></div>
          <span className="ec-event-count">{selectedEvents.length} {selectedEvents.length === 1 ? "event" : "events"}</span>
        </div>
        {records === undefined ? <p className="ec-loading">Loading calendar events…</p> : selectedEvents.length ? <div className="ec-event-list">
          {selectedEvents.map(event => {
            const style = eventStyles[event.type];
            const Icon = style.icon;
            return <article key={event.id} className={`ec-event-card ${style.chip}`}>
              <span className="ec-event-icon"><Icon size={18}/></span>
              <div className="ec-event-copy"><p>{event.title}</p>{event.subtitle && <span>{event.subtitle}</span>}{event.endDate && event.endDate > event.date && <span>Continues through {readableDate(event.endDate)}</span>}</div>
            </article>;
          })}
        </div> : <div className="ec-empty-state"><CalendarDays size={28}/><p>No events on this date</p><span>Choose another date to view company events.</span></div>}
      </section>
      <p className="ec-privacy-note"><Info size={15}/> <span>Birthdays show the employee’s name and calendar date only. Birth year and other personal details are never displayed.</span></p>
    </main>
  );
}
