"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { Clock3, Eye } from "lucide-react";
import { useAdminStatus } from "@/components/admin/admin-status";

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
  const { success, error: notifyError } = useAdminStatus();
  const decideOvertime = useMutation(api.overtime.decide);
  const recommendOvertime = useMutation(api.overtime.recommend);
  const updateOvertimeMinutes = useMutation(api.overtime.updateRequestedMinutes);
  const [overtimeNotes, setOvertimeNotes] = useState<Record<string, string>>({});
  const [approvedMinutes, setApprovedMinutes] = useState<Record<string, string>>({});
  const [requestedMinutes, setRequestedMinutes] = useState<Record<string, string>>({});
  const [busyRequest, setBusyRequest] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState(() => shiftDate(today(), -6));
  const [toDate, setToDate] = useState(today);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [overtimeFilter, setOvertimeFilter] = useState<"all" | "overtime_only" | "awaiting_supervisor" | "awaiting_admin" | "approved" | "rejected" | "no_overtime">("all");
  const hourly = useQuery(api.wages.hourlyAdminData,
    fromDate && toDate && fromDate <= toDate ? { fromDate, toDate, page, pageSize, overtimeFilter } : "skip");

  const rows = hourly?.rows ?? [];
  const pageCount = hourly?.pageCount ?? 1;
  const totalCount = hourly?.totalCount ?? 0;
  const totalPayableMinutes = hourly?.totalPayableMinutes ?? 0;
  const totalEarningsPaise = hourly?.totalEarningsPaise ?? 0;
  const reviewCount = hourly?.reviewCount ?? 0;
  const overtimeStats = hourly?.overtimeStats;

  if (account === undefined || account === null) return <section className="sec"><p className="sub">Loading account permissions…</p></section>;

  return <section className="sec">
    <p className="sub">Automatically calculated payable hours. Review attendance and exceptions here.</p>
    <div className="grid-2-equal mt-4">
      <div className="kpi card"><span className="kpi-label">Attendance records</span><span className="kpi-val">{totalCount}</span></div>
      <div className="kpi card"><span className="kpi-label">Total payable hours</span><span className="kpi-val">{(totalPayableMinutes / 60).toFixed(2)}h</span></div>
      <div className="kpi card"><span className="kpi-label">Payable earnings</span><span className="kpi-val">{money(totalEarningsPaise)}</span></div>
      <div className="kpi card"><span className="kpi-label">Needs review</span><span className="kpi-val">{reviewCount}</span></div>
    </div>
    <div className="grid-2-equal mt-4">
      <div className="kpi card"><span className="kpi-label">Awaiting supervisor</span><span className="kpi-val">{overtimeStats?.awaitingSupervisorCount ?? 0}</span></div>
      <div className="kpi card"><span className="kpi-label">Awaiting admin</span><span className="kpi-val">{overtimeStats?.awaitingAdminCount ?? 0}</span></div>
      <div className="kpi card"><span className="kpi-label">Approved overtime</span><span className="kpi-val">{((overtimeStats?.approvedOvertimeMinutes ?? 0) / 60).toFixed(2)}h</span></div>
      <div className="kpi card"><span className="kpi-label">Rejected requests</span><span className="kpi-val">{overtimeStats?.rejectedOvertimeCount ?? 0}</span></div>
    </div>
    <div className="panel mt-4">
      <div className="employee-directory-toolbar">
        <label className="policy-field">From date<input className="input" type="date" value={fromDate} max={toDate} onChange={event => { setFromDate(event.target.value); setPage(1); }} /></label>
        <label className="policy-field">To date<input className="input" type="date" value={toDate} min={fromDate} onChange={event => { setToDate(event.target.value); setPage(1); }} /></label>
        <label className="policy-field">Overtime filter
          <select className="input" value={overtimeFilter} onChange={event => { setOvertimeFilter(event.target.value as typeof overtimeFilter); setPage(1); }}>
            <option value="all">All workforce records</option>
            <option value="overtime_only">Overtime only</option>
            <option value="awaiting_supervisor">Awaiting supervisor</option>
            <option value="awaiting_admin">Awaiting admin</option>
            <option value="approved">Approved overtime</option>
            <option value="rejected">Rejected overtime</option>
            <option value="no_overtime">No overtime</option>
          </select>
        </label>
        <span className="t-caption text-tertiary">Maximum range: 31 days · Asia/Kolkata</span>
      </div>
      <p className="t-caption text-tertiary mt-3">30-min break deducted for shifts ≥ 8 hours.</p>
      {hourly === undefined ? <p className="sub">Loading hourly attendance…</p>
        : hourly.truncated ? <p className="form-error">More than 5,000 attendance events were found. Narrow the date range.</p>
        : hourly.rows.length === 0 ? <div className="empty-state"><Clock3 size={24} /><strong>No matching workforce records</strong><p>Try another overtime filter or date range.</p></div>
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
                <td>{formatWorkforceTime(row.lastCheckOutAt)}{row.systemGeneratedCheckout && <span className="system-info-tooltip" tabIndex={0} title="This checkout was generated automatically by Orchid One because an employee checkout was not recorded." aria-label="View automatic checkout details"><Eye size={14} /></span>}</td>
                <td>{Math.floor(row.attendanceMinutes / 60)}h {row.attendanceMinutes % 60}m</td>
                <td>{row.automaticBreakMinutes} min</td>
                <td><strong>{payableHours}h</strong></td>
                <td>{row.ratePaise == null ? "Not configured" : money(row.ratePaise) + "/hr"}</td>
                <td><strong>{money(row.regularEarningsPaise)}</strong></td>
                <td><strong>{row.approvedOvertimeMinutes ?? 0} min approved</strong>
                  {row.overtimeEarningsPaise != null && <small>{money(row.overtimeEarningsPaise)}</small>}
                  {row.pendingOvertimeMinutes > 0 && <small>{row.pendingOvertimeMinutes} min awaiting review</small>}
                  {row.overtimeRequests?.length > 0 && <div className="wage-form mt-2">
                    {row.overtimeRequests.map((request: { _id: Id<"overtimeRequests">; requestedMinutes: number; reason: string; status: string; supervisorRecommendation?: string; supervisorNote?: string; supervisorReviewer?: { name?: string; role?: string } | null; finalReviewer?: { name?: string; role?: string } | null; approvedMinutes?: number; reviewerNote?: string }) => <div key={String(request._id)} className="panel p-2 mt-2 workforce-overtime-request">
                      <div className="workforce-overtime-request__summary"><strong>{request.requestedMinutes} min requested</strong><span className="system-info-tooltip workforce-overtime-request__reason" tabIndex={0} data-tooltip={request.reason || "Automatically detected overtime request details are unavailable."} aria-label={"View overtime detection details: " + (request.reason || "No details available")}><Eye size={15} /></span></div>
                      {request.status === "pending" && account.role === "supervisor" && !request.supervisorRecommendation
                        ? <div className="col gap-2 mt-2">
                          <label className="policy-field">Adjust overtime minutes
                            <input className="input" type="number" min={1} max={request.requestedMinutes} step={1} value={requestedMinutes[String(request._id)] ?? String(request.requestedMinutes)} onChange={event => setRequestedMinutes(current => ({ ...current, [String(request._id)]: event.target.value }))} />
                          </label>
                          <div className="row gap-2">
                            <button className="btn btn-outline btn-sm" disabled={busyRequest !== null || Number(requestedMinutes[String(request._id)] ?? request.requestedMinutes) === request.requestedMinutes} onClick={async () => { const minutes = Number(requestedMinutes[String(request._id)] ?? request.requestedMinutes); if (!Number.isSafeInteger(minutes) || minutes <= 0 || minutes > request.requestedMinutes) { notifyError("Minutes must be a whole number between 1 and the detected request duration."); return; } setBusyRequest(String(request._id)); try { await updateOvertimeMinutes({ requestId: request._id, requestedMinutes: minutes }); success("Overtime minutes updated."); } catch (error) { notifyError(error instanceof Error ? error.message : "Could not update overtime minutes."); } finally { setBusyRequest(null); } }}>Save minutes</button>
                          </div>
                          <label className="policy-field">Recommendation note
                            <textarea className="input" style={{ width: "100%", minWidth: 0, boxSizing: "border-box", resize: "vertical" }} rows={3} value={overtimeNotes[String(request._id)] ?? ""} onChange={event => setOvertimeNotes(current => ({ ...current, [String(request._id)]: event.target.value }))} placeholder="Required when recommending rejection" />
                          </label>
                          <div className="row gap-2">
                            <button className="btn btn-primary btn-sm" disabled={busyRequest !== null} onClick={async () => { setBusyRequest(String(request._id)); try { await recommendOvertime({ requestId: request._id, decision: "approved", note: overtimeNotes[String(request._id)] }); success("Supervisor recommendation submitted."); } catch (error) { notifyError(error instanceof Error ? error.message : "Recommendation failed."); } finally { setBusyRequest(null); } }}>Recommend</button>
                            <button className="btn btn-outline btn-sm" disabled={busyRequest !== null || !(overtimeNotes[String(request._id)] ?? "").trim()} onClick={async () => { setBusyRequest(String(request._id)); try { await recommendOvertime({ requestId: request._id, decision: "rejected", note: overtimeNotes[String(request._id)] }); success("Supervisor rejection recommendation submitted."); } catch (error) { notifyError(error instanceof Error ? error.message : "Recommendation failed."); } finally { setBusyRequest(null); } }}>Recommend reject</button>
                          </div></div>
                        : request.status === "pending" && (account.role === "admin" || account.role === "superadmin") && request.supervisorRecommendation
                          ? <><small className="workforce-overtime-request__review">Supervisor {request.supervisorRecommendation}: {request.supervisorReviewer?.name ?? "Supervisor"} {request.supervisorNote ?? ""}</small>
                            <label className="policy-field">Final approved minutes<input className="input" type="number" min={0} max={request.requestedMinutes} value={approvedMinutes[String(request._id)] ?? String(request.requestedMinutes)} onChange={event => setApprovedMinutes(current => ({ ...current, [String(request._id)]: event.target.value }))} /></label>
                            <label className="policy-field">Final decision note<textarea className="input" style={{ width: "100%", minWidth: 0, boxSizing: "border-box", resize: "vertical" }} rows={3} value={overtimeNotes[String(request._id)] ?? ""} onChange={event => setOvertimeNotes(current => ({ ...current, [String(request._id)]: event.target.value }))} placeholder="Required when rejecting" /></label>
                            <div className="row gap-2 mt-2">
                              <button className="btn btn-primary btn-sm" disabled={busyRequest !== null} onClick={async () => { const minutes = Number(approvedMinutes[String(request._id)] ?? request.requestedMinutes); if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > request.requestedMinutes) { notifyError("Approved minutes must be a whole number within the requested duration."); return; } setBusyRequest(String(request._id)); try { await decideOvertime({ requestId: request._id, decision: "approved", approvedMinutes: minutes }); success("Overtime approved."); } catch (error) { notifyError(error instanceof Error ? error.message : "Approval failed."); } finally { setBusyRequest(null); } }}>Approve</button>
                              <button className="btn btn-outline btn-sm" disabled={busyRequest !== null || !(overtimeNotes[String(request._id)] ?? "").trim()} onClick={async () => { setBusyRequest(String(request._id)); try { await decideOvertime({ requestId: request._id, decision: "rejected", note: overtimeNotes[String(request._id)] }); success("Overtime rejected."); } catch (error) { notifyError(error instanceof Error ? error.message : "Rejection failed."); } finally { setBusyRequest(null); } }}>Reject</button>
                            </div></>
                          : <span className={"badge " + (request.status === "approved" ? "badge-success" : request.status === "pending" ? "badge-warning" : "badge-neutral")}>{request.status === "pending" ? request.supervisorRecommendation ? "Awaiting final decision" : "Awaiting supervisor" : request.status}</span>}{request.status === "approved" && <small>Approved: {request.approvedMinutes ?? 0} min · {request.finalReviewer?.name ?? "Administrator"} ({request.finalReviewer?.role ?? "admin"})</small>}{request.status === "approved" && request.reviewerNote && <small>{request.reviewerNote}</small>}
                    </div>)}
                  </div>}
                </td>
                <td>{row.incomplete ? <span className="badge badge-warning">Incomplete punches</span>
                  : row.shiftIssue ? <span className="badge badge-warning">{row.shiftIssue}</span>
                  : row.pendingPunchReview ? <span className="badge badge-warning">Punch review pending</span>
                  : <><span className="badge badge-success">Auto-calculated</span><small>Regular hours · review only</small></>}</td>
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
  </section>;
}
