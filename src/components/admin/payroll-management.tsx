"use client";

import { getAdminErrorMessage } from "@/lib/admin-errors";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { indiaDateKey, indiaDateParts, formatIndiaDate } from "@/lib/timezone";
import { CheckCircle2, LockKeyhole, Play, Wallet, Trash2 } from "lucide-react";

const money=(p?:number)=>p===undefined?"—":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(p/100);
const today=()=>indiaDateKey();
const monthStart=()=>today().slice(0,7)+"-01";
const monthEnd=()=>{const {year,month}=indiaDateParts();return `${year}-${String(month).padStart(2,"0")}-${String(new Date(Date.UTC(year,month,0)).getUTCDate()).padStart(2,"0")}`;};

export function PayrollManagement(){
 const periods=useQuery(api.payroll.listPeriods,{});
 const account=useQuery(api.account.getMyAccountStatus,{});
 const isSupervisor=account?.role==="supervisor";
 const submitForApproval=useMutation(api.payroll.submitPeriodForApproval);
 const generate=useMutation(api.payroll.generatePeriod);
 const approve=useMutation(api.payroll.approvePeriod);
 const lock=useMutation(api.payroll.lockPeriod);
 const deletePayroll=useMutation(api.payroll.deletePeriod);
 const [fromDate,setFromDate]=useState(monthStart);
 const [toDate,setToDate]=useState(monthEnd);
 const [periodType,setPeriodType]=useState<"weekly"|"monthly"|"custom">("monthly");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(""),[expanded,setExpanded]=useState<string|null>(null);
 async function run(action:()=>Promise<any>,success:string){setBusy(true);setError("");setMessage("");try{await action();setMessage(success);}catch(e){setError(getAdminErrorMessage(e, "Payroll operation failed."));}finally{setBusy(false);}}
 if(periods===undefined||account===undefined)return <section className="sec"><p className="sub">Loading payroll periods…</p></section>;
 return <section className="sec">
  <div className="page-head"><div><h2 className="t-h1" style={{fontSize:22}}>Payroll</h2><p className="sub">Configure pay periods, calculate wages, review payroll and publish employee payslips.</p></div><span className="badge badge-neutral">{periods.length} payroll periods</span></div>
  <div className="wage-scope-note"><Wallet size={18}/><span><strong>Payroll controls</strong> — periods are defined by HR. Generation creates an immutable draft calculation; approval publishes payslips; locking closes the period against further workflow changes.</span></div>
  {message&&<div className="onboarding-success" role="status"><CheckCircle2 size={16}/>{message}</div>}{error&&<div className="auth-error" role="alert">{error}</div>}
  <div className="panel mt-4"><div className="panel-head"><strong>Create payroll period</strong><span className="t-caption text-tertiary">Choose a payroll cycle and date range</span></div><div className="panel-body wage-form">
   <div className="grid-2-equal"><label className="policy-field">Period type<select className="input" value={periodType} onChange={e=>setPeriodType(e.target.value as any)}><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="custom">Custom</option></select></label><label className="policy-field">From date<input className="input" type="date" value={fromDate} max={toDate} onChange={e=>setFromDate(e.target.value)}/></label><label className="policy-field">To date<input className="input" type="date" value={toDate} min={fromDate} onChange={e=>setToDate(e.target.value)}/></label></div>
   <p className="t-caption text-tertiary">{periodType === "weekly" ? "Weekly payroll includes hourly and daily-wage employees only. Permanent employees are excluded and remain in monthly payroll." : periodType === "monthly" ? "Monthly payroll includes permanent, hourly and daily-wage employees. Permanent employees receive their fixed monthly salary once in this cycle." : "Custom payroll includes all supported employee types for the selected exceptional date range. Check existing payroll periods to avoid duplicate salary processing."} Hourly regular pay is calculated from verified attendance within the shift window. 30 minutes are deducted for shifts of 8 hours or more. Post-shift time is paid only through approved overtime. Incomplete or unverified attendance is excluded. Employees without applicable wage configuration or payable activity are omitted from the generated run.</p>
   <button className="btn btn-primary" disabled={busy||!fromDate||!toDate||fromDate>toDate} onClick={()=>void run(()=>generate({fromDate,toDate,periodType}),"Payroll draft generated. Review each employee record before approval.")}><Play size={16}/>{busy?"Processing…":"Generate payroll draft"}</button>
  </div></div>
  <div className="page-head mt-6"><div><h3 className="t-h3">Payroll history</h3><p className="sub">Supervisors prepare drafts and submit them for administrator approval. Only approved and locked payslips are visible to employees.</p></div></div>
  <div className="col gap-3">{periods.length===0?<div className="panel"><div className="panel-body empty-state"><Wallet size={28}/><h3 className="t-h3">No payroll periods yet</h3><p className="t-body-sm text-secondary">Create a pay period to generate the first payroll draft.</p></div></div>:periods.map(period=><article className="panel" key={period._id}>
   <div className="panel-head"><div className="col"><strong>{period.fromDate} – {period.toDate}</strong><span className="t-caption text-tertiary">{period.periodType.toUpperCase()} · {period.employeeCount??period.records.length} employees · {period.status.replace("_"," ")}</span>{period.status==="pending_approval"&&<span className="t-caption text-secondary">Recommended by {period.submittedByName||"Supervisor"}{period.submittedAt?` · ${formatIndiaDate(period.submittedAt,{dateStyle:"medium",timeStyle:"short"})}`:""}</span>}</div><div className="row gap-2">{!isSupervisor&&(period.status==="draft"||period.status==="pending_approval")&&<button className="btn btn-primary btn-sm" disabled={busy||!period.records.length} onClick={()=>void run(()=>approve({periodId:period._id}),"Payroll approved. Payslips are now available to employees.")}>Approve & publish</button>}{isSupervisor&&period.status==="draft"&&<button className="btn btn-primary btn-sm" disabled={busy||!period.records.length} onClick={()=>void run(()=>submitForApproval({periodId:period._id}),"Payroll submitted to admin for approval.")}>Submit for approval</button>}{!isSupervisor&&period.status==="approved"&&<button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>void run(()=>lock({periodId:period._id}),"Payroll period locked.")}><LockKeyhole size={14}/> Lock period</button>}{!isSupervisor&&period.canDelete&&<button className="btn btn-outline btn-sm" disabled={busy} onClick={()=>{if(window.confirm(`Permanently delete payroll ${period.fromDate} – ${period.toDate} (${period.status}) and ${period.records.length} employee wage records? This cannot be undone. Audit history will be retained.`)){void run(()=>deletePayroll({periodId:period._id,confirmation:"DELETE PAYROLL"}),"Payroll period and associated wage records permanently deleted. Audit history retained.");}}}><Trash2 size={14}/> Delete payroll</button>}<button className="btn btn-outline btn-sm" onClick={()=>setExpanded(expanded===period._id?null:period._id)}>{expanded===period._id?"Hide details":"Review details"}</button></div></div>
   <div className="panel-body">{period.status==="pending_approval"&&<div className="rounded-xl border border-[#e7dced] bg-[#faf7fb] p-3 mb-4"><strong className="text-sm text-[#4b2852]">Supervisor recommendation</strong><p className="text-xs text-[#756879] mt-1">Review the employee-wise calculations, earnings, deductions and net pay below before approving this payroll period. Approval publishes the payslips.</p></div>}<div className="grid-3"><div><span className="t-caption text-tertiary">Gross</span><p className="t-h3">{money(period.totalGrossPaise)}</p></div><div><span className="t-caption text-tertiary">Deductions</span><p className="t-h3">{money(period.totalDeductionsPaise)}</p></div><div><span className="t-caption text-tertiary">Net payroll</span><p className="t-h3">{money(period.totalNetPaise)}</p></div></div>
   {expanded===period._id&&<div className="employee-directory-table-wrap mt-4"><table className="employee-directory-table"><thead><tr><th>Employee</th><th>Type</th><th>Gross</th><th>Deduction</th><th>Net pay</th><th>Status</th></tr></thead><tbody>{period.records.map(record=><><tr key={record._id}><td><strong>{record.employeeName}</strong><small>{record.employeeCode}</small></td><td><PayrollRateLabel record={record}/></td><td>{money(record.grossPaise)}</td><td>{money((record.deductions??[]).reduce((s:number,x:any)=>s+x.amountPaise,0))}</td><td><strong>{money(record.totalPaise)}</strong></td><td><span className="badge badge-neutral">{record.status}</span></td></tr><tr key={record._id+"-time-breakdown"}><td colSpan={6}><PayrollTimeBreakdown record={record}/></td></tr>{period.status==="draft"&&<tr key={record._id+"-adjustment"}><td colSpan={6}><DraftAdjustment recordId={record._id}/></td></tr>}</>)}</tbody></table>{period.records.length===0&&<p className="sub">No employee payroll records were generated.</p>}</div>}
   </div></article>)}</div>
 </section>;
}


function formatHours(minutes?:number){if(typeof minutes!=="number"||!Number.isFinite(minutes)||minutes<0)return "—";const h=Math.floor(minutes/60),m=Math.round(minutes%60);return h+"h "+String(m).padStart(2,"0")+"m";}
function formatPaise(paise?:number){return typeof paise==="number"&&Number.isFinite(paise)?new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(paise/100):"—";}
function uniqueRates(lines:any[]=[]){return [...new Set(lines.map(line=>line.ratePaise).filter((rate):rate is number=>typeof rate==="number"&&rate>0))];}
function groupPayrollLines(lines:any[],includeMultiplier=false){
 const groups=new Map<string,{minutes:number;ratePaise:number;multiplier?:number}>();
 for(const line of lines){
  if(typeof line.minutes!=="number"||typeof line.ratePaise!=="number")continue;
  const multiplier=includeMultiplier?(line.multiplier??1):undefined;
  const key=String(line.ratePaise)+":"+String(multiplier??"");
  const current=groups.get(key)??{minutes:0,ratePaise:line.ratePaise,multiplier};
  current.minutes+=line.minutes;
  groups.set(key,current);
 }
 return [...groups.values()];
}
function PayrollRateLabel({record}:{record:any}){
 const snapshot=record.calculationSnapshot??{};
 if(record.employmentType==="hourly"){
  const regularRates=uniqueRates(snapshot.regularLines??[]);
  const rate=regularRates.length===1?regularRates[0]:record.ratePaise;
  const label=regularRates.length>1?"Variable rate":typeof rate==="number"&&rate>0?formatPaise(rate)+"/hr":"Rate unavailable";
  return <div><span className="capitalize">Hourly</span><small style={{display:"block",marginTop:2,fontWeight:600,color:"var(--text-secondary)"}}>{label}</small></div>;
 }
 if(record.employmentType==="daily")return <div><span>Daily</span><small style={{display:"block",marginTop:2,fontWeight:600,color:"var(--text-secondary)"}}>{formatPaise(record.ratePaise)}/day · {record.payableDays??0} days</small></div>;
 return <span className="capitalize">{record.employmentType}</span>;
}
function PayrollTimeBreakdown({record}:{record:any}){
 const snapshot=record.calculationSnapshot??{};
 if(record.employmentType==="hourly"){
  const regularLines=groupPayrollLines(snapshot.regularLines??[]);
  const overtimeLines=groupPayrollLines(snapshot.overtimeLines??[],true);
  const paidLeaveLines=snapshot.paidLeaveLines??[];
  const paidLeaveMinutes=typeof snapshot.paidLeaveMinutes==="number"?snapshot.paidLeaveMinutes:0;
  const hasDetailedTime=typeof snapshot.regularMinutes==="number"||typeof snapshot.overtimeMinutes==="number"||typeof snapshot.breakMinutes==="number"||regularLines.length>0||overtimeLines.length>0||paidLeaveMinutes>0;
  if(!hasDetailedTime){
   return <div style={{padding:"8px 10px",fontSize:12,color:"var(--text-secondary)",background:"var(--surface-subtle, #faf9fb)",borderTop:"1px solid var(--border-subtle, #eee)"}}>
    {typeof record.payableMinutes==="number"&&record.payableMinutes>0?<><strong style={{color:"var(--text-primary)"}}>Payable time</strong> {formatHours(record.payableMinutes)} <span>· Detailed regular/overtime split unavailable for this saved draft.</span></>:<span>Attendance breakdown unavailable for this saved draft. Regenerate the draft to capture verified hours and rates.</span>}
   </div>;
  }
  const regularLineMinutes=regularLines.reduce((sum,line)=>sum+line.minutes,0);
  const regularMinutes=regularLineMinutes>0?regularLineMinutes:(typeof snapshot.regularMinutes==="number"?snapshot.regularMinutes:0);
  const overtimeLineMinutes=overtimeLines.reduce((sum,line)=>sum+line.minutes,0);
  const overtimeMinutes=overtimeLineMinutes>0?overtimeLineMinutes:(typeof snapshot.overtimeMinutes==="number"?snapshot.overtimeMinutes:0);
  const breakMinutes=typeof snapshot.breakMinutes==="number"?snapshot.breakMinutes:undefined;
  return <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"6px 18px",padding:"8px 10px",fontSize:12,color:"var(--text-secondary)",background:"var(--surface-subtle, #faf9fb)",borderTop:"1px solid var(--border-subtle, #eee)"}}>
   <span><strong style={{color:"var(--text-primary)"}}>Regular</strong> {formatHours(regularMinutes)}{regularLines.length===1?" · "+formatPaise(regularLines[0].ratePaise)+"/hr":regularLines.length>1?" · "+regularLines.map(line=>formatHours(line.minutes)+" @ "+formatPaise(line.ratePaise)+"/hr").join(" + "):""}</span>
   {paidLeaveMinutes>0&&<span><strong style={{color:"var(--text-primary)"}}>Paid leave</strong> {formatHours(paidLeaveMinutes)} · {formatPaise(snapshot.paidLeavePaise)}{paidLeaveLines.length>0?" · "+paidLeaveLines.map((line:any)=>line.workDate+" ("+line.leaveTypeName+")").join(", "):""}</span>}
   {overtimeLines.length>0?<span><strong style={{color:"var(--text-primary)"}}>Approved OT</strong> {overtimeLines.map(line=>{const multiplier=line.multiplier??1;const effectiveRate=Math.round(line.ratePaise*multiplier);return formatHours(line.minutes)+" · "+formatPaise(line.ratePaise)+"/hr × "+multiplier+" = "+formatPaise(effectiveRate)+"/hr";}).join(" · ")}</span>:overtimeMinutes>0?<span><strong style={{color:"var(--text-primary)"}}>Approved OT</strong> {formatHours(overtimeMinutes)} · Rate unavailable in this saved snapshot</span>:<span><strong style={{color:"var(--text-primary)"}}>Approved OT</strong> None</span>}
   {typeof breakMinutes==="number"&&breakMinutes>0&&<span><strong style={{color:"var(--text-primary)"}}>Break</strong> {formatHours(breakMinutes)}</span>}
  </div>;
 }
 if(record.employmentType==="daily"){
  const workMinutes=typeof snapshot.attendanceWorkMinutes==="number"?snapshot.attendanceWorkMinutes:record.payableMinutes;
  const breakMinutes=snapshot.attendanceBreakMinutes;
  if(typeof workMinutes!=="number")return <div style={{padding:"8px 10px",fontSize:12,color:"var(--text-secondary)"}}>Attendance time details unavailable for this saved draft.</div>;
  return <div style={{display:"flex",gap:16,flexWrap:"wrap",padding:"8px 10px",fontSize:12,color:"var(--text-secondary)",background:"var(--surface-subtle, #faf9fb)",borderTop:"1px solid var(--border-subtle, #eee)"}}>
   <span><strong style={{color:"var(--text-primary)"}}>Recorded work</strong> {formatHours(workMinutes)}</span>
   {typeof breakMinutes==="number"&&breakMinutes>0&&<span><strong style={{color:"var(--text-primary)"}}>Break</strong> {formatHours(breakMinutes)}</span>}
  </div>;
 }
 return null;
}
function DraftAdjustment({recordId}:{recordId:any}){
 const add=useMutation(api.payroll.addDraftAdjustment);
 const [open,setOpen]=useState(false);
 const [category,setCategory]=useState<"earning"|"deduction">("deduction");
 const [label,setLabel]=useState("");const [amount,setAmount]=useState("");const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function submit(){setBusy(true);setMessage("");try{await add({recordId,category,label,amountPaise:Math.round(Number(amount)*100),reason});setLabel("");setAmount("");setReason("");setMessage("Adjustment added");}catch(e){setMessage(getAdminErrorMessage(e, "Adjustment failed"));}finally{setBusy(false);}}
 return <div style={{padding:"6px 0"}}><button type="button" className="btn btn-outline btn-sm" onClick={()=>setOpen(!open)}>{open?"Cancel":"Add adjustment"}</button>{open&&<div className="row gap-2" style={{flexWrap:"wrap",alignItems:"end",padding:"10px 0"}}><label className="policy-field">Adjustment type<select className="input" value={category} onChange={e=>setCategory(e.target.value as any)}><option value="deduction">Deduction / advance</option><option value="earning">Additional earning</option></select></label><label className="policy-field">Label<input className="input" value={label} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Salary advance"/></label><label className="policy-field">Amount (₹)<input className="input" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="policy-field">Reason<input className="input" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Required for audit"/></label><button className="btn btn-outline btn-sm" disabled={busy||!label.trim()||!reason.trim()||!(Number(amount)>0)} onClick={()=>void submit()}>{busy?"Saving…":"Save adjustment"}</button>{message&&<small className="t-caption text-tertiary">{message}</small>}</div>}</div>;
}
