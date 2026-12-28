"use client";

/**
 * DEPRECATED / UNUSED EMPLOYEE UI PROTOTYPE
 *
 * This React implementation is NOT the active employee application.
 * The active employee experience is served by:
 *   - src/app/employee/page.tsx
 *   - src/components/employee-realtime-frame.tsx
 *   - OrchidHRM/employee_mobileApp.html
 *   - public/employee-controller.js
 *
 * Do not add employee-facing features here. Implement them in the active
 * OrchidHRM employee application and its authenticated Next.js/Convex APIs.
 * Retained temporarily as a development reference only.
 */


import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { authClient } from "@/lib/auth-client";
import { EmployeePolicies } from "@/components/employee/employee-policies";
import { ChangePassword } from "@/components/auth/change-password";

type Screen = "home" | "attendance" | "hours" | "payslips" | "requests" | "documents" | "performance" | "tasks" | "notifications" | "helpdesk" | "more" | "policies" | "profile";
type Tab = "home" | "attendance" | "performance" | "requests" | "more";
const dateLabel = (v: number | string) => new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",year:"numeric"}).format(typeof v==="number"?new Date(v):new Date(v+"T00:00:00"));
const timeLabel = (v:number) => new Intl.DateTimeFormat("en-IN",{hour:"2-digit",minute:"2-digit",hour12:true}).format(new Date(v));
const money = (v:number) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(v/100);
const shiftTime = (v?:number) => v==null?"—":`${String(Math.floor(v/60)%24).padStart(2,"0")}:${String(v%60).padStart(2,"0")}`;

const DefaultProfileIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
    <path d="M4 20c0-3.314 3.582-6 8-6s8 2.686 8 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export function DeprecatedEmployeePortalPrototype() {
 const router=useRouter(), session=authClient.useSession();
 const account=useQuery(api.account.getMyAccountStatus,session.data?{}:"skip");
 const allowed=!!session.data&&account?.status==="active"&&account.role==="employee"&&!!account.employeeId;
 const workspace=useQuery(api.employee.myWorkspace,allowed?{}:"skip");
 const timeZone=workspace?.linked?workspace.timeZone:"Asia/Kolkata";
 const companyDocuments=useQuery(api.companyDocuments.listPublishedForEmployee,allowed?{}:"skip");
 const punch=useMutation(api.attendance.recordPunch);
 const uploadUrl=useMutation(api.employee.generateDocumentUploadUrl);
 const saveDocument=useMutation(api.employee.saveMyDocument);
 const confirmOvertime=useMutation(api.employee.confirmMyOvertimeRequest);
 const payslips=useQuery(api.payroll.myPayslips,allowed?{}:"skip");
 const [selectedPayslip,setSelectedPayslip]=useState<any>(null);
 const [screen,setScreen]=useState<Screen>("home"),[tab,setTab]=useState<Tab>("home");
 const [clock,setClock]=useState(()=>new Date()),[notice,setNotice]=useState("");
 const workDate=new Intl.DateTimeFormat("en-CA",{timeZone:timeZone}).format(clock);
 const myWork=useQuery(api.teamsWork.myWorkDashboard,allowed?{workDate}:"skip");
 const updateWork=useMutation(api.teamsWork.updateMyWorkStatus);
 const feedbackState=useQuery(api.performanceFeedback.myDailyFeedback,allowed?{}:"skip");
 const submitFeedback=useMutation(api.performanceFeedback.submitDailyFeedback);
 const [feedbackForm,setFeedbackForm]=useState({completedWork:"",achievements:"",challenges:"",selfRating:3,nextDayPlan:"",additionalFeedback:""});
 const [feedbackBusy,setFeedbackBusy]=useState(false);

 const [busy,setBusy]=useState(false),[uploadBusy,setUploadBusy]=useState(false),[docType,setDocType]=useState("Identity"),[uploadNotice,setUploadNotice]=useState("");
 useEffect(()=>{const t=window.setInterval(()=>setClock(new Date()),1000);return()=>window.clearInterval(t)},[]);
 const linked=workspace?.linked===true, profile=linked?workspace.profile:null, shifts=linked?(workspace.shifts??[]):[], shift=shifts[0]??null;
 const fullName=profile?[profile.firstName,profile.lastName].filter(Boolean).join(" "):"";
 const finalizedDays=linked?(workspace.performance?.attendanceDays??[]).filter(day=>day.workDate<workDate&&!!day.lastCheckOutAt&&(day.status==="present"||day.status==="late")).sort((a,b)=>b.workDate.localeCompare(a.workDate)):[];
 const events=useMemo(()=>{if(!linked)return[];const day=new Intl.DateTimeFormat("en-CA",{timeZone:timeZone}).format(clock);return workspace.attendance.filter(e=>new Intl.DateTimeFormat("en-CA",{timeZone:timeZone}).format(new Date(e.receivedAt))===day).sort((a,b)=>a.receivedAt-b.receivedAt)},[workspace,linked,clock]);
 const pendingPunch=events.some(e=>e.reviewStatus==="pending"),acceptedEvents=events.filter(e=>e.locationType==="remote"||e.geofencePassed===true||e.reviewStatus==="approved");
 const last=acceptedEvents.at(-1),working=last?.eventType==="check_in"||last?.eventType==="break_end",nextPunch=working?"check_out":"check_in";
 const hours=useMemo(()=>{let start:number|null=null,total=0;for(const e of acceptedEvents){if(e.eventType==="check_in"||e.eventType==="break_end")start=e.receivedAt;if((e.eventType==="check_out"||e.eventType==="break_start")&&start!==null){total+=Math.max(0,e.receivedAt-start);start=null}}if(start!==null)total+=Math.max(0,clock.getTime()-start);return total/3600000},[acceptedEvents,clock]);
 function navigate(next:Screen){setScreen(next);setTab(["home","attendance","performance","requests","more"].includes(next)?next as Tab:"more");setNotice("")}
 async function signOut(){await authClient.signOut();router.replace("/login");router.refresh()}
 async function attendance(){
  if(!linked){setNotice("Your employee profile is not linked. Please contact HR.");return}
  const remote=workspace?.location?.locationType==="remote";
  setBusy(true);setNotice("");
  const submit=async(gps?:{latitude:number;longitude:number;accuracyM:number})=>{
   try{
    const result=await punch({eventType:nextPunch,...gps,clientTimestamp:Date.now(),idempotencyKey:crypto.randomUUID()});
    setNotice(remote?"Remote attendance recorded successfully.":result.geofencePassed?"Attendance recorded successfully.":"Punch recorded outside the attendance area and flagged for review.");
   }catch(e){setNotice(e instanceof Error?e.message:"Unable to record attendance.");}
   finally{setBusy(false);}
  };
  if(!navigator.geolocation){
   if(remote){await submit();return}
   setBusy(false);setNotice("Location services are required for this physical workplace.");return;
  }
  navigator.geolocation.getCurrentPosition(
   position=>void submit({latitude:position.coords.latitude,longitude:position.coords.longitude,accuracyM:position.coords.accuracy}),
   error=>{
    if(remote){void submit();return}
    setBusy(false);setNotice(error.code===error.PERMISSION_DENIED?"Location permission is required for this physical workplace.":"Unable to obtain your location.");
   },
   {enableHighAccuracy:true,timeout:15000,maximumAge:0}
  );
 }
 async function upload(file:File){if(!["application/pdf","image/jpeg","image/png"].includes(file.type)){setUploadNotice("Choose a PDF, JPG or PNG document.");return}setUploadBusy(true);setUploadNotice("");try{const url=await uploadUrl({});const response=await fetch(url,{method:"POST",headers:{"Content-Type":file.type},body:file});if(!response.ok)throw new Error("Upload failed. Please try again.");const result=await response.json() as {storageId:Id<"_storage">};await saveDocument({storageId:result.storageId,documentType:docType,originalFileName:file.name,mimeType:file.type});setUploadNotice("Document uploaded · awaiting HR verification.")}catch(e){setUploadNotice(e instanceof Error?e.message:"Unable to upload document.")}finally{setUploadBusy(false)}}
 if(session.isPending||(session.data&&(account===undefined||(allowed&&workspace===undefined))))return <main className="oe-loading"><img src="https://raw.githubusercontent.com/Mohamed-Abu-Bakkar/Orchid_One/feature/orchid-one-production/OrchidHRM/assets/android/launchericon-192x192.png" alt=""/><p>Preparing your Orchid workspace…</p></main>;
 if(!session.data)return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><img src="https://raw.githubusercontent.com/Mohamed-Abu-Bakkar/Orchid_One/feature/orchid-one-production/OrchidHRM/assets/android/launchericon-192x192.png" alt="Orchid One"/> ORCHID ONE</div><p className="auth-eyebrow">ORCHID FLOWERS</p><h1>People. Workforce. Performance.</h1><p className="auth-subtitle">Your employee workspace for attendance, documents and requests.</p><a className="auth-submit auth-link-button" href="/login">Sign in</a><p className="auth-switch">New employee? <a href="/register">Register here</a></p></section></main>;
 if(!account||account.status!=="active")return <main className="oe-loading"><h1>Account unavailable</h1><p>Contact your Orchid Flowers administrator.</p><button onClick={signOut}>Sign out</button></main>;
 if(!allowed)return <main className="oe-loading"><h1>Employee access only</h1><button onClick={()=>router.replace("/admin")}>Open administration</button></main>;
 const heading:Record<Screen,string>={home:"Orchid One",attendance:"Attendance",hours:"Working Hours",payslips:"Payslips",requests:"My Requests",documents:"My Documents",performance:"Performance",tasks:"My Tasks",notifications:"Notifications",helpdesk:"Helpdesk",more:"More",policies:"Policies",profile:"My Profile"};
 return <main className="oe-app"><div className="oe-shell">
 <header className="oe-topbar">{screen!=="home"&&<button className="oe-icon-button" onClick={()=>navigate("home")} aria-label="Back">‹</button>}<div className="oe-brand"><strong>Orchid One</strong><span>Employee{profile?.employeeCode?` · ${profile.employeeCode}`:""}</span></div><div className="oe-top-actions"><button className="oe-icon-button" onClick={()=>navigate("notifications")} aria-label="Notifications">♧</button><button className="oe-avatar" onClick={()=>navigate("profile")} aria-label="Profile"><DefaultProfileIcon size={18} /></button></div></header>
 {screen==="home"&&<section className="oe-screen"><div className="oe-home-heading"><h1>{profile?`Good ${Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"}).format(clock))<12?"morning":Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"}).format(clock))<17?"afternoon":"evening"}, ${profile.firstName}`:"Welcome to Orchid One"}</h1><p>Here is your daily summary for today.</p></div>
 {!linked?<Empty title="Employee profile not linked" detail="Your account is active, but HR has not linked an employee record yet. Attendance and employee records will become available after linking."/>:<>
 <article className="oe-hero-card"><div className="oe-shift-pill">{shift?`${shift.name} · ${shiftTime(shift.startMinute)} – ${shiftTime(shift.endMinute)}`:"Shift not assigned"}</div><time>{clock.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit"})}</time><p>{working?"You are checked in · working":"You are not checked in yet"}</p><small>{shift?"Assigned shift":"No active shift information available"}</small><button disabled={busy||!shift||pendingPunch} onClick={attendance}>{busy?(workspace?.location?.locationType==="remote"?"Recording attendance…":"Verifying location…"):nextPunch==="check_in"?"Check In":"Check Out"}</button></article>
 <div className="oe-stat-grid"><Stat label="Today's hours" value={hours.toFixed(1)} note={working?"Currently working":"Recorded today"}/><Stat label="Month attendance" value="—" note="Summary not available"/><Stat label="Leave balance" value={workspace.leaveBalances.length?String(workspace.leaveBalances.reduce((n,x)=>n+Math.max(0,x.allocated-x.used-x.pending),0)):"—"} note="Configured balances"/><Stat label="Latest wage" value={workspace.wageRecords[0]?money(workspace.wageRecords[0].totalPaise):"—"} note={workspace.wageRecords[0]?.status.replace("_"," ")??"No wage record"}/></div>
 <p className="oe-section-label">Quick actions</p><div className="oe-quick-grid"><Quick icon="▤" label="Payslips" onClick={()=>navigate("payslips")}/><Quick icon="▧" label="Documents" onClick={()=>navigate("documents")}/><Quick icon="✓" label="Policies" onClick={()=>navigate("policies")}/><Quick icon="◉" label="Helpdesk" onClick={()=>navigate("helpdesk")}/><Quick icon="✓" label="My Tasks" onClick={()=>navigate("tasks")}/></div>
 <p className="oe-section-label">Recent attendance</p><div className="oe-list-card">{events.length?events.slice(-3).reverse().map(e=><div className="oe-list-row" key={e._id}><span className="oe-list-icon">◷</span><span className="oe-list-copy"><strong>{e.eventType.replace("_"," ")}</strong><small>{timeLabel(e.receivedAt)} · {e.locationType==="remote"?(e.accuracyM?`Remote · GPS ±${Math.round(e.accuracyM)}m`:"Remote · GPS unavailable"):`GPS ±${Math.round(e.accuracyM??0)}m`}</small></span><span className={e.locationType==="remote"||e.geofencePassed===true?"oe-status oe-status-success":"oe-status oe-status-warning"}>{e.reviewStatus==="pending"?"Pending review":e.reviewStatus==="rejected"?"Rejected":e.locationType==="remote"?(e.accuracyM?"Remote · GPS recorded":"Remote · no GPS"):(e.geofencePassed?"Verified":"Approved")}</span></div>):<Empty title="No attendance recorded today" detail="Attendance events will appear here after a successful punch."/>}</div>
 </>}</section>}
 {screen==="attendance"&&<section className="oe-screen"><PageHeading title="Attendance" eyebrow="WORKFORCE" subtitle={dateLabel(clock.getTime())}/>{!linked?<Empty title="Employee profile not linked" detail="Attendance is unavailable until HR links your account to an active employee record."/>:<><article className="oe-hero-card oe-attendance-hero"><div className="oe-location-mark">⌖</div><p className="oe-section-label">Working time today</p><time>{hours.toFixed(2)} hrs</time><p>{working?"Checked in · working":"Not checked in"}</p>{pendingPunch&&<p className="oe-attendance-pending">A punch is awaiting supervisor review. Further punches are temporarily disabled.</p>}<button disabled={busy||!shift||pendingPunch} onClick={attendance}>{busy?"Verifying location…":nextPunch==="check_in"?"Check In":"Check Out"}</button></article><div className="oe-list-card">{shifts.length?shifts.map((item:any,index:number)=><div className="oe-list-row" key={item.name+index}><span className="oe-list-copy"><strong>{shifts.length>1?`Shift ${index+1}`:"Your shift"}</strong><small>{item.name} · Break {item.breakMinutes} min</small></span><strong>{shiftTime(item.startMinute)} – {shiftTime(item.endMinute)}</strong></div>):<div className="oe-list-row"><span className="oe-list-copy"><strong>Your shift</strong><small>No shift assigned</small></span><strong>—</strong></div>}</div><p className="oe-section-label">Team by shifts</p><div className="oe-list-card"><Empty title="Team details are not available" detail="Team visibility and shift-based access rules are not configured. No coworker information is displayed."/></div><p className="oe-section-label">Attendance history</p><div className="oe-list-card">{workspace.attendance.length?workspace.attendance.slice(0,15).map(e=><div className="oe-list-row" key={e._id}><span className="oe-list-icon">◷</span><span className="oe-list-copy"><strong>{e.eventType.replace("_"," ")}</strong><small>{dateLabel(e.receivedAt)} · {timeLabel(e.receivedAt)}</small></span><span className={e.locationType==="remote"||e.geofencePassed===true?"oe-status oe-status-success":"oe-status oe-status-warning"}>{e.reviewStatus==="pending"?"Pending review":e.reviewStatus==="rejected"?"Rejected":e.locationType==="remote"?(e.accuracyM?"Remote · GPS recorded":"Remote · no GPS"):(e.geofencePassed?"Verified":"Approved")}</span></div>):<Empty title="No attendance records" detail="Your attendance history will appear here."/>}</div></>}</section>}
 {screen==="hours"&&<section className="oe-screen"><PageHeading title="Working Hours" eyebrow="MY TIME" subtitle="Finalized attendance · up to yesterday"/><div className="oe-stat-grid"><Stat label="Finalized days" value={String(finalizedDays.length)} note="Completed shifts"/><Stat label="Payable hours" value={(finalizedDays.reduce((sum,day)=>sum+day.payableMinutes,0)/60).toFixed(1)} note="After breaks"/></div><p className="oe-section-label">Daily breakdown</p><div className="oe-list-card">{finalizedDays.length?finalizedDays.slice(0,14).map(day=><div className="oe-list-row" key={day.workDate}><span className="oe-list-icon">◷</span><span className="oe-list-copy"><strong>{dateLabel(day.workDate)}</strong><small>{day.firstCheckInAt?timeLabel(day.firstCheckInAt):"—"} – {day.lastCheckOutAt?timeLabel(day.lastCheckOutAt):"—"} · Break {day.breakMinutes}m</small></span><strong>{Math.floor(day.payableMinutes/60)}h {day.payableMinutes%60}m</strong></div>):<Empty title="No finalized working hours" detail="Completed shifts will appear here after checkout and attendance verification."/>}</div></section>}
 {screen==="payslips" && (
  <section className="oe-screen">
   <PageHeading title="Payslips" eyebrow="MY PAY" subtitle="Approved payroll statements" />
   {selectedPayslip ? (
    <>
     <div className="row gap-2">
      <button className="oe-secondary-button" onClick={() => setSelectedPayslip(null)}>Back to payslips</button>
      <button className="oe-secondary-button" onClick={() => window.print()}>Print / Save PDF</button>
     </div>
     <style jsx global>{`@media print {
      body * { visibility: hidden !important; }
      .oe-payslip-print, .oe-payslip-print * { visibility: visible !important; }
      .oe-payslip-print { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; background: #fff !important; color: #111 !important; box-shadow: none !important; }
     }`}</style>
     <article className="oe-list-card oe-payslip-print">
      <div className="oe-list-row">
       <span className="oe-list-copy"><strong>ORCHID FLOWERS · ORCHID ONE</strong><small>Employee payslip</small></span>
       <strong>{selectedPayslip.payslipNumber ?? "Payslip"}</strong>
      </div>
      <div className="oe-list-row">
       <span className="oe-list-copy"><strong>{selectedPayslip.calculationSnapshot?.employeeName ?? fullName}</strong><small>{profile?.employeeCode} · {profile?.designation ?? "Employee"}</small></span>
       <strong>{selectedPayslip.employmentType.toUpperCase()}</strong>
      </div>
      <div className="oe-list-row">
       <span className="oe-list-copy"><strong>Pay period</strong><small>{dateLabel(selectedPayslip.period.fromDate)} – {dateLabel(selectedPayslip.period.toDate)}</small></span>
       <span className="oe-status oe-status-success">Finalized</span>
      </div>
      <p className="oe-section-label">Earnings</p>
      {(selectedPayslip.earnings ?? []).map((line: any, i: number) => (
       <div className="oe-list-row" key={i}><span>{line.label}</span><strong>{money(line.amountPaise)}</strong></div>
      ))}
      <p className="oe-section-label">Deductions</p>
      {(selectedPayslip.deductions ?? []).length > 0 ? (
       (selectedPayslip.deductions ?? []).map((line: any, i: number) => (
        <div className="oe-list-row" key={i}>
         <span className="oe-list-copy"><strong>{line.label}</strong><small>{line.reason ?? ""}</small></span>
         <strong>{money(line.amountPaise)}</strong>
        </div>
       ))
      ) : (
       <div className="oe-list-row"><span>No deductions recorded</span><strong>{money(0)}</strong></div>
      )}
      <div className="oe-list-row"><span><strong>Gross earnings</strong></span><strong>{money(selectedPayslip.grossPaise)}</strong></div>
      <div className="oe-list-row"><span><strong>Total deductions</strong></span><strong>{money((selectedPayslip.deductions ?? []).reduce((sum: number, item: any) => sum + item.amountPaise, 0))}</strong></div>
      <div className="oe-list-row">
       <span className="oe-list-copy"><strong>Net pay</strong><small>{selectedPayslip.calculationSnapshot?.notes ?? ""}</small></span>
       <strong>{money(selectedPayslip.totalPaise)}</strong>
      </div>
      <p className="oe-caption">Payroll approval does not confirm that payment has been transferred.</p>
     </article>
    </>
   ) : (
    <div className="oe-list-card">
     {payslips === undefined ? (
      <Empty title="Loading payslips" detail="Retrieving your approved payroll records." />
     ) : payslips.length > 0 ? (
      payslips.map((payslip: any) => (
       <button type="button" className="oe-list-row" key={payslip._id} onClick={() => setSelectedPayslip(payslip)}>
        <span className="oe-list-icon">₹</span>
        <span className="oe-list-copy">
         <strong>{dateLabel(payslip.period.fromDate)} – {dateLabel(payslip.period.toDate)}</strong>
         <small>{payslip.payslipNumber} · {payslip.status}</small>
        </span>
        <strong>{money(payslip.totalPaise)}</strong>
       </button>
      ))
     ) : (
      <Empty title="No payslips available" detail="Your payslip will appear here after payroll is approved by HR." />
     )}
    </div>
   )}
  </section>
 )}
 {screen==="documents"&&<section className="oe-screen"><PageHeading title="My Documents" eyebrow="MY RECORDS" subtitle="Your employee documents and verification status"/>{linked&&<div className="oe-upload-card"><strong>Upload document</strong><p>Add a document to your employee records.</p><select value={docType} onChange={e=>setDocType(e.target.value)}><option>Identity</option><option>Education</option><option>Employment</option><option>Address proof</option><option>Other</option></select><label className="oe-upload-button">{uploadBusy?"Uploading…":"Choose file"}<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={uploadBusy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.currentTarget.value=""}}/></label>{uploadNotice&&<p role="status">{uploadNotice}</p>}</div>}<div className="oe-list-card">{linked&&workspace.documents.length?workspace.documents.map(x=><div className="oe-list-row" key={x._id}><span className="oe-list-icon">▧</span><span className="oe-list-copy"><strong>{x.documentType}</strong><small>{x.originalFileName} · {dateLabel(x.uploadedAt)}</small></span><span className="oe-status oe-status-neutral">{x.reviewStatus}</span>{x.url&&<a href={x.url} target="_blank" rel="noreferrer">Open</a>}</div>):<Empty title={linked?"No documents available":"Employee profile not linked"} detail="Employee documents will appear after they are uploaded or assigned."/>}</div><p className="oe-section-label">Company documents</p><div className="oe-list-card">{companyDocuments?.length?companyDocuments.map(x=><div className="oe-list-row" key={x._id}><span className="oe-list-copy"><strong>{x.title}</strong><small>{x.category} · {x.originalFileName}</small></span>{x.url&&<a href={x.url} target="_blank" rel="noreferrer">Open</a>}</div>):<Empty title="No company documents published" detail="Documents shared by Orchid Flowers will appear here."/>}</div></section>}
 {screen==="tasks"&&(
  <section className="oe-screen">
   <PageHeading title="My Tasks" eyebrow="WORK ASSIGNMENTS" subtitle="Work assigned to you by Orchid Flowers"/>
   {!linked ? (
    <Empty title="Employee profile not linked" detail="Your account must be linked to an active employee record to view assigned work."/>
   ) : !myWork ? (
    <p className="oe-muted">Loading your assignments…</p>
   ) : (
    <>
     <p className="oe-section-label">Upcoming and due work</p>
     <div className="oe-list-card">
      {myWork.assignments?.length ? myWork.assignments.map((task:any)=>(
       <article className="oe-list-row" key={task.progressId}>
        <span className="oe-list-copy">
         <strong>{task.title}</strong>
         <small>{task.category} · {dateLabel(task.workDate)} · {task.priority} priority</small>
         {task.description && <small>{task.description}</small>}
         {task.reviewNote && <small>Reviewer note: {task.reviewNote}</small>}
        </span>
        <span className="oe-status oe-status-neutral">{task.status.replaceAll("_"," ")}</span>
        <span className="oe-task-actions">
         {task.status==="not_started" && <button className="oe-secondary-button" onClick={()=>void updateWork({progressId:task.progressId,status:"in_progress"}).catch(e=>setNotice(e instanceof Error?e.message:"Unable to update task."))}>Start</button>}
         {task.status==="in_progress" && <button className="oe-secondary-button" onClick={()=>void updateWork({progressId:task.progressId,status:"submitted_for_review"}).catch(e=>setNotice(e instanceof Error?e.message:"Unable to submit task."))}>Submit for review</button>}
        </span>
       </article>
      )) : <Empty title="No assigned tasks" detail="New work assignments will appear here when your supervisor assigns them."/>}
     </div>
     <p className="oe-section-label">Completed and past work</p>
     <div className="oe-list-card">
      {myWork.history?.length ? myWork.history.map((task:any)=>(
       <div className="oe-list-row" key={task.progressId}>
        <span className="oe-list-copy">
         <strong>{task.title}</strong>
         <small>{task.category} · {dateLabel(task.workDate)}</small>
        </span>
        <span className="oe-status oe-status-neutral">{task.status.replaceAll("_"," ")}</span>
       </div>
      )) : <Empty title="No work history yet" detail="Past assignments will appear here."/>}
     </div>
    </>
   )}
  </section>
 )}

 {screen==="performance"&&<section className="oe-screen"><PageHeading title="Performance" eyebrow="MY WORK" subtitle="Daily reflection and self-feedback"/>{!feedbackState?<p className="oe-muted">Loading feedback settings…</p>:!feedbackState.workingDay?<Empty title="No feedback required today" detail="Today is configured as a non-working day for your location."/>:feedbackState.record&&!feedbackState.record.reopenedAt?<div className="oe-list-card"><div className="oe-list-row"><span className="oe-list-copy"><strong>Daily feedback submitted</strong><small>{dateLabel(feedbackState.record.submittedAt)} · Deadline {feedbackState.deadline}</small></span><span className="oe-status oe-status-success">Submitted</span></div><p className="oe-section-label">Work completed</p><p>{feedbackState.record.completedWork}</p><p className="oe-section-label">Achievements</p><p>{feedbackState.record.achievements}</p><p className="oe-section-label">Challenges</p><p>{feedbackState.record.challenges}</p><p className="oe-section-label">Self-rating</p><strong>{feedbackState.record.selfRating}/5</strong><p className="oe-section-label">Tomorrow's plan</p><p>{feedbackState.record.nextDayPlan}</p>{feedbackState.record.additionalFeedback&&<p>{feedbackState.record.additionalFeedback}</p>}</div>:feedbackState.locked?<Empty title="Submission deadline passed" detail="Daily feedback is locked. Contact your administrator if you need the form reopened."/>:<form className="oe-list-card" onSubmit={async e=>{e.preventDefault();setFeedbackBusy(true);setNotice("");try{await submitFeedback({workDate:feedbackState.workDate,...feedbackForm});setNotice("Daily feedback submitted successfully.");setFeedbackForm({completedWork:"",achievements:"",challenges:"",selfRating:3,nextDayPlan:"",additionalFeedback:""});}catch(error){setNotice(error instanceof Error?error.message:"Unable to submit feedback.");}finally{setFeedbackBusy(false);}}}><div className="oe-list-row"><strong>Daily self-feedback</strong><span className="oe-status oe-status-neutral">Due {feedbackState.deadline}</span></div>{([["completedWork","Work completed today"],["achievements","Achievements and targets"],["challenges","Challenges or blockers"],["nextDayPlan","Plan for next working day"]] as const).map(([key,label])=><label className="oe-feedback-field" key={key}>{label}<textarea required maxLength={3000} rows={3} value={feedbackForm[key]} onChange={e=>setFeedbackForm(v=>({...v,[key]:e.target.value}))}/></label>)}<label className="oe-feedback-field">Self-rating (1–5)<select value={feedbackForm.selfRating} onChange={e=>setFeedbackForm(v=>({...v,selfRating:Number(e.target.value)}))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label><label className="oe-feedback-field">Additional feedback (optional)<textarea rows={3} maxLength={3000} value={feedbackForm.additionalFeedback} onChange={e=>setFeedbackForm(v=>({...v,additionalFeedback:e.target.value}))}/></label><button disabled={feedbackBusy} type="submit">{feedbackBusy?"Submitting…":"Submit daily feedback"}</button></form>}</section>}
 {screen==="notifications"&&<section className="oe-screen"><PageHeading title="Notifications" eyebrow="UPDATES" subtitle="Updates related to your employee account"/><div className="oe-list-card">{linked&&workspace.notifications.length?workspace.notifications.map(x=><div className="oe-list-row" key={x._id}><span className="oe-list-icon">♧</span><span className="oe-list-copy"><strong>{x.title}</strong><small>{x.body} · {dateLabel(x.createdAt)}</small></span><span className="oe-status oe-status-neutral">{x.readAt?"Read":"New"}</span></div>):<Empty title="You're all caught up" detail="New notifications will appear here."/>}</div></section>}
 {screen==="policies"&&<section className="oe-screen"><PageHeading title="Policies" eyebrow="ORCHID FLOWERS" subtitle="Review company policies and acknowledgements"/><EmployeePolicies/></section>}
 {screen==="helpdesk"&&<section className="oe-screen"><PageHeading title="Helpdesk" eyebrow="SUPPORT" subtitle="Get assistance with your Orchid One account"/><Empty title="Helpdesk requests are not configured yet" detail="Ticket routing and service-level rules have not been defined. Contact your supervisor or HR team for assistance."/></section>}
 {screen==="profile"&&profile&&<section className="oe-screen"><PageHeading title="My Profile" eyebrow="MY ACCOUNT" subtitle="Your employee information"/><div className="oe-list-card"><div className="oe-profile-heading"><div><strong>{fullName}</strong><small>{profile.designation||"Employee"}</small></div></div>{[["Employee ID",profile.employeeCode],["Email",profile.email],["Phone",profile.phone],["Department",workspace?.department?.name],["Location",workspace?.location?.name],["Employment type",profile.employmentType],["Joining date",profile.joiningDate?dateLabel(profile.joiningDate):undefined],["Account status",profile.status]].map(([k,v])=><div className="oe-profile-field" key={String(k)}><span>{k}</span><strong>{v||"Not available"}</strong></div>)}</div><ChangePassword className="oe-secondary-button" /><button className="oe-secondary-button" onClick={signOut}>Sign out</button></section>}{screen==="profile"&&!profile&&<section className="oe-screen"><PageHeading title="My Profile" eyebrow="MY ACCOUNT" subtitle="Your employee information"/><Empty title="Employee profile not linked" detail="HR has not linked an employee record to this account."/><ChangePassword className="oe-secondary-button" /><button className="oe-secondary-button" onClick={signOut}>Sign out</button></section>}
 {screen==="more"&&<section className="oe-screen"><PageHeading title="More" eyebrow="ORCHID ONE" subtitle="Your account and company resources"/><div className="oe-list-card">{[["profile","My Profile","Account details"],["hours","Working Hours","Attendance history"],["payslips","Payslips","Wage records"],["notifications","Notifications","Account updates"],["policies","Policies","Company policies"],["helpdesk","Helpdesk","Get assistance"]].map(([id,label,detail])=><button className="oe-more-row" key={id} onClick={()=>navigate(id as Screen)}><span className="oe-list-icon">›</span><span className="oe-list-copy"><strong>{label}</strong><small>{detail}</small></span><span>›</span></button>)}</div><button className="oe-secondary-button" onClick={signOut}>Sign out</button></section>}
 {notice&&<p className="oe-notice" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></p>}
 <nav className="oe-bottom-nav" aria-label="Employee navigation">{([["home","⌂","Home"],["attendance","◉","Attendance"],["performance","▥","Performance"],["requests","▤","Requests"],["more","⋯","More"]] as const).map(([id,icon,label])=><button key={id} className={tab===id?"active":""} onClick={()=>navigate(id)}><span>{icon}</span>{label}</button>)}</nav>
 </div></main>;
}
function Empty({title,detail}:{title:string;detail:string}){return <div className="oe-empty"><span>◌</span><strong>{title}</strong><p>{detail}</p></div>}
function PageHeading({eyebrow,title,subtitle}:{eyebrow:string;title:string;subtitle:string}){return <div className="oe-page-heading"><p className="oe-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div>}
function Stat({label,value,note}:{label:string;value:string;note:string}){return <div className="oe-stat-card"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>}
function Quick({icon,label,onClick}:{icon:string;label:string;onClick:()=>void}){return <button className="oe-quick-action" onClick={onClick}><span>{icon}</span><small>{label}</small></button>}
