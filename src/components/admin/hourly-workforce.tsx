"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { Clock3 } from "lucide-react";
import { OvertimeManagement } from "@/components/admin/overtime-management";

const WORKFORCE_TIME_ZONE = "Asia/Kolkata";
const money = (paise?: number | null) => paise == null
  ? "—"
  : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(paise / 100);
const dateInWorkforceTimeZone = (date: Date) => new Intl.DateTimeFormat("en-CA", {
  timeZone: WORKFORCE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
}).format(date);
const shiftDate = (dateKey: string, days: number) => {
  const date = new Date(dateKey + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const today = () => dateInWorkforceTimeZone(new Date());
const formatWorkforceTime = (timestamp: number | null) => timestamp === null
  ? "—"
  : new Intl.DateTimeFormat("en-IN", {
      timeZone: WORKFORCE_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: true,
    }).format(new Date(timestamp));

export function HourlyWorkforce() {
  const account = useQuery(api.account.getMyAccountStatus, {});
  const [fromDate, setFromDate] = useState(() => shiftDate(today(), -6));
  const [toDate, setToDate] = useState(today);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const hourly = useQuery(api.wages.hourlyAdminData,
    fromDate && toDate && fromDate <= toDate ? { fromDate, toDate, page, pageSize } : "skip");

  const rows = hourly?.rows ?? [];
  const pageCount = hourly?.pageCount ?? 1;
  const totalCount = hourly?.totalCount ?? 0;
  const totalPayableMinutes = hourly?.totalPayableMinutes ?? 0;
  const totalEarningsPaise = hourly?.totalEarningsPaise ?? 0;
  const reviewCount = hourly?.reviewCount ?? 0;

  if (account === undefined) return <section className="sec"><p className="sub">Loading account permissions…</p></section>;

  return <section className="sec">
    <p className="sub">Automatically calculated payable hours. Review attendance and exceptions here.</p>
    <div className="grid-2-equal mt-4">
      <div className="kpi card"><span className="kpi-label">Attendance records</span><span className="kpi-val">{totalCount}</span></div>
      <div className="kpi card"><span className="kpi-label">Total payable hours</span><span className="kpi-val">{(totalPayableMinutes / 60).toFixed(2)}h</span></div>
      <div className="kpi card"><span className="kpi-label">Payable earnings</span><span className="kpi-val">{money(totalEarningsPaise)}</span></div>
      <div className="kpi card"><span className="kpi-label">Needs review</span><span className="kpi-val">{reviewCount}</span></div>
    </div>
    <div className="panel mt-4">
      <div className="employee-directory-toolbar">
        <label className="policy-field">From date<input className="input" type="date" value={fromDate} max={toDate} onChange={event => { setFromDate(event.target.value); setPage(1); }} /></label>
        <label className="policy-field">To date<input className="input" type="date" value={toDate} min={fromDate} onChange={event => { setToDate(event.target.value); setPage(1); }} /></label>
        <span className="t-caption text-tertiary">Maximum range: 31 days · Asia/Kolkata</span>
      </div>
      <p className="t-caption text-tertiary mt-3">30-min break deducted for shifts ≥ 8 hours.</p>
      {hourly === undefined ? <p className="sub">Loading hourly attendance…</p>
        : hourly.truncated ? <p className="form-error">More than 5,000 attendance events were found. Narrow the date range.</p>
        : hourly.rows.length === 0 ? <div className="empty-state"><Clock3 size={24} /><strong>No hourly attendance records</strong><p>Employee check-in and check-out events will appear here.</p></div>
        : <div className="employee-directory-table-wrap">
          <table className="employee-directory-table">
            <thead><tr>
              <th>Employee / date</th><th>Check-in</th><th>Check-out</th><th>Attendance</th>
              <th>Break deducted</th><th>Payable hours</th><th>Hourly rate</th><th>Payable amount</th><th>Overtime</th><th>Review</th>
            </tr></thead>
            <tbody>{rows.map(row => {
              const shiftTime = (minute: number | null) => minute === null ? "—"
                : minute === 1440 ? "24:00"
                : String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
              const payableHours = (row.maxRegularMinutes / 60).toFixed(2);
              return <tr key={String(row.employeeId) + ":" + row.workDate}>
                <td><strong>{row.employeeName}</strong><small>{row.employeeCode} · {row.workDate}</small>
                  <small className={row.shiftIssue ? "text-amber-700" : "text-tertiary"}>
                    {row.shiftName ? row.shiftName + " · " + shiftTime(row.shiftStartMinute) + "–" + shiftTime(row.shiftEndMinute) + (row.shiftOvernight ? " (+1 day)" : "") : row.shiftIssue ?? "Shift unavailable"}
                  </small>
                </td>
                <td>{formatWorkforceTime(row.firstCheckInAt)}</td>
                <td>{formatWorkforceTime(row.lastCheckOutAt)}{row.systemGeneratedCheckout && <small>System-generated</small>}</td>
                <td>{Math.floor(row.attendanceMinutes / 60)}h {row.attendanceMinutes % 60}m</td>
                <td>{row.automaticBreakMinutes} min</td>
                <td><strong>{payableHours}h</strong></td>
                <td>{row.ratePaise == null ? "Not configured" : money(row.ratePaise) + "/hr"}</td>
                <td><strong>{money(row.regularEarningsPaise)}</strong></td>
                <td><strong>{((row.approvedOvertimeMinutes ?? 0) / 60).toFixed(2)}h approved</strong>
                  {row.overtimeEarningsPaise != null && <small>{money(row.overtimeEarningsPaise)}</small>}
                  {row.pendingOvertimeMinutes > 0 && <small>{(row.pendingOvertimeMinutes / 60).toFixed(2)}h awaiting review</small>}
                </td>
                <td>{row.incomplete ? <span className="badge badge-warning">Incomplete punches</span>
                  : row.shiftIssue ? <span className="badge badge-warning">{row.shiftIssue}</span>
                  : row.pendingPunchReview ? <span className="badge badge-warning">Punch review pending</span>
                  : <><span className="badge badge-success">Auto-calculated</span><small>Review only · no approval needed</small></>}</td>
              </tr>;
            })}</tbody>
          </table>
          <div className="workforce-pagination">
            <span className="t-caption text-tertiary">Showing {rows.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, rows.length)} of {totalCount} records</span>
            <div className="row gap-2">
              <label className="t-caption text-tertiary">Rows
                <select className="input workforce-page-size" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
                  <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
                </select>
              </label>
              <button className="btn btn-outline btn-sm" type="button" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous</button>
              <span className="t-caption">Page {page} of {pageCount}</span>
              <button className="btn btn-outline btn-sm" type="button" disabled={page >= pageCount} onClick={() => setPage(current => current + 1)}>Next</button>
            </div>
          </div>
        </div>}
    </div>
    <div className="mt-6">
      <div className="page-head">
        <div>
          <h3 className="t-h2">Overtime review</h3>
          <p className="sub">Review employee-confirmed overtime alongside hourly workforce records. Supervisor recommendations and final administrator decisions stay separate.</p>
        </div>
      </div>
      <OvertimeManagement />
    </div>
  </section>;
}
