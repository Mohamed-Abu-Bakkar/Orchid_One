"use client";
import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { indiaDateKey, formatIndiaDate } from "@/lib/timezone";
import { CheckCircle2, UserPlus } from "lucide-react";
import { CreatableSelect } from "@/components/admin/creatable-select";

export function EmployeeOnboarding() {
  const account = useQuery(api.account.getMyAccountStatus, {});
  const options = useQuery(api.employee.listOnboardingOptions, {});
  const accounts = useQuery(api.employee.listAccountsForLinking, (account?.role === "superadmin" || account?.role === "admin") ? {} : "skip");
  const createEmployee = useMutation(api.employee.createForAdmin);
  const recommendations = useQuery(api.employee.listOnboardingRecommendations, {});
  const createRecommendation = useMutation(api.employee.createOnboardingRecommendation);
  const updateRecommendation = useMutation(api.employee.updateOnboardingRecommendation);
  const submitRecommendation = useMutation(api.employee.submitOnboardingRecommendation);
  const reviewRecommendation = useMutation(api.employee.reviewOnboardingRecommendation);
  const [draftId,setDraftId]=useState<any>(null);
  const [expandedRecommendation,setExpandedRecommendation]=useState<string|null>(null);
  const [reviewingRecommendation,setReviewingRecommendation]=useState<string|null>(null);
  const createDepartment = useMutation(api.employee.createDepartmentForAdmin);
  const createLocationDraft = useMutation(api.employee.createLocationDraftForAdmin);
  const [firstName,setFirstName]=useState("");
  const [lastName,setLastName]=useState("");
  const [email,setEmail]=useState("");
  const [phone,setPhone]=useState("");
  const [designation,setDesignation]=useState("");
  const [employmentType,setEmploymentType]=useState("permanent");
  const [status,setStatus]=useState("pending");
  const [joiningDate,setJoiningDate]=useState("");
  const [dateOfBirth,setDateOfBirth]=useState("");
  const [departmentId,setDepartmentId]=useState("");
  const [locationId,setLocationId]=useState("");
  const [defaultShiftId,setDefaultShiftId]=useState("");
  const [userId,setUserId]=useState("");
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [optionMessage,setOptionMessage]=useState("");
  const unlinked=useMemo(()=>accounts?.filter(a=>!a.employeeId&&a.role==="employee")??[],[accounts]);
  const reset=()=>{setFirstName("");setLastName("");setEmail("");setPhone("");setDesignation("");setEmploymentType("permanent");setStatus("pending");setJoiningDate("");setDateOfBirth("");setDepartmentId("");setLocationId("");setDefaultShiftId("");setUserId("");};

  const submit=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();setSaving(true);setError("");setMessage("");
    try {
      const result=await createEmployee({
        firstName,lastName:lastName||undefined,email:email||undefined,phone,designation,
        employmentType:employmentType as "permanent"|"hourly"|"daily"|"contract",
        status:status as "active"|"inactive"|"pending"|"archived",joiningDate,dateOfBirth,
        departmentId:departmentId as any,locationId:locationId as any,defaultShiftId:defaultShiftId?defaultShiftId as any:undefined,userId:userId?userId as any:undefined
      });
      setMessage(`Employee ${result.employeeCode} created${result.linked?" and account linked":". Account can be linked later from User Management."}`);
      reset();
    } catch(err) {setError(err instanceof Error?err.message:"Unable to create employee.");}
    finally {setSaving(false);}
  };
  if(options===undefined||account===undefined||recommendations===undefined||((account?.role==="superadmin"||account?.role==="admin")&&accounts===undefined))return <section className="sec"><p className="sub">Loading onboarding options…</p></section>;
  if(account?.role==="supervisor") return <section className="sec"><div className="page-head"><div><h2 className="t-h1" style={{fontSize:22}}>Employee onboarding</h2><p className="sub">Prepare employee recommendations. An administrator must approve before an employee record is created.</p></div></div><form className="panel onboarding-panel" onSubmit={async e=>{e.preventDefault();setSaving(true);setError("");try{if(!draftId){const r=await createRecommendation({firstName,lastName:lastName||undefined,email:email||undefined,phone,designation,employmentType:employmentType as any,joiningDate,dateOfBirth,departmentId:departmentId as any,locationId:locationId as any,defaultShiftId:defaultShiftId?defaultShiftId as any:undefined});setDraftId(r.recommendationId);setMessage("Draft saved. Submit it when ready.");}else{await updateRecommendation({recommendationId:draftId,firstName,lastName:lastName||undefined,email:email||undefined,phone,designation,employmentType:employmentType as any,joiningDate,dateOfBirth,departmentId:departmentId as any,locationId:locationId as any,defaultShiftId:defaultShiftId?defaultShiftId as any:undefined});await submitRecommendation({recommendationId:draftId});setDraftId(null);reset();setMessage("Recommendation submitted to an administrator.");}}catch(err){setError(err instanceof Error?err.message:"Unable to save recommendation.");}finally{setSaving(false);}}}><div className="panel-head"><strong>{draftId?"Submit saved recommendation":"New employee recommendation"}</strong></div><div className="panel-body"><div className="policy-form-grid"><label className="policy-field">First name *<input className="input" required value={firstName} onChange={e=>setFirstName(e.target.value)}/></label><label className="policy-field">Last name<input className="input" value={lastName} onChange={e=>setLastName(e.target.value)}/></label><label className="policy-field">Email<input className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label className="policy-field">Phone *<input className="input" required value={phone} onChange={e=>setPhone(e.target.value)}/></label><label className="policy-field">Designation *<input className="input" required value={designation} onChange={e=>setDesignation(e.target.value)}/></label><label className="policy-field">Date of birth *<input className="input" type="date" required value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)}/></label><label className="policy-field">Joining date *<input className="input" type="date" required value={joiningDate} onChange={e=>setJoiningDate(e.target.value)}/></label><label className="policy-field">Department *<select className="input" required value={departmentId} onChange={e=>setDepartmentId(e.target.value)}><option value="">Select</option>{options.departments.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select></label><label className="policy-field">Location *<select className="input" required value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Select</option>{options.locations.map(l=><option key={l._id} value={l._id}>{l.name}</option>)}</select></label><label className="policy-field">Default shift<select className="input" value={defaultShiftId} onChange={e=>setDefaultShiftId(e.target.value)}><option value="">None</option>{options.shifts.map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></label><label className="policy-field">Employment type<select className="input" value={employmentType} onChange={e=>setEmploymentType(e.target.value)}><option value="permanent">Permanent</option><option value="hourly">Hourly</option><option value="daily">Daily</option><option value="contract">Contract</option></select></label></div>{error&&<p className="auth-error">{error}</p>}{message&&<p className="onboarding-success">{message}</p>}<button className="btn btn-primary" type="submit" disabled={saving||!options.departments.length||!options.locations.length}>{saving?"Saving…":draftId?"Submit for admin approval":"Save draft"}</button></div></form><div className="panel mt-4"><div className="panel-head"><strong>My recommendations</strong></div><div className="panel-body">{recommendations.map(r=><p key={r._id}>{r.firstName} {r.lastName??""} · {r.status.replace("_"," ")}</p>)}</div></div></section>;
  return <section className="sec">
    <div className="page-head"><div><h2 className="t-h1" style={{fontSize:22}}>Employee onboarding</h2><p className="sub">Create the employee record first. Linking an existing login account is optional.</p></div><span className="badge badge-neutral">Automatic code · ORC-0001</span></div>
    <div className="panel mt-4"><div className="panel-head"><div><strong>Supervisor recommendations</strong><p className="t-caption text-tertiary">Review submitted employee details before creating an employee record.</p></div><span className="badge badge-warning">{recommendations.filter(r=>r.status==="pending_approval").length} awaiting review</span></div><div className="panel-body">{recommendations.filter(r=>r.status==="pending_approval").map(r=><article key={r._id} className="rounded-xl border border-[#e8e0eb] p-4 mb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><strong className="text-base">{r.firstName} {r.lastName??""}</strong><p className="t-caption text-tertiary mt-1">{r.designation} · {r.employmentType} · {r.departmentName} · {r.locationName}</p><p className="t-caption text-tertiary mt-1">Recommended by <strong>{r.submittedByName}</strong>{r.submittedAt?` · ${formatIndiaDate(r.submittedAt,{dateStyle:"medium",timeStyle:"short"})}`:""}</p></div><button className="btn btn-outline btn-sm" type="button" onClick={()=>setExpandedRecommendation(expandedRecommendation===r._id?null:r._id)}>{expandedRecommendation===r._id?"Hide details":"Review recommendation"}</button></div>{expandedRecommendation===r._id&&<div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 rounded-lg bg-[#faf8fb] p-3"><div><span className="t-caption text-tertiary">Phone</span><p className="text-sm font-medium">{r.phone}</p></div><div><span className="t-caption text-tertiary">Email</span><p className="text-sm font-medium break-all">{r.email||"Not provided"}</p></div><div><span className="t-caption text-tertiary">Date of birth</span><p className="text-sm font-medium">{r.dateOfBirth}</p></div><div><span className="t-caption text-tertiary">Joining date</span><p className="text-sm font-medium">{r.joiningDate}</p></div><div><span className="t-caption text-tertiary">Department</span><p className="text-sm font-medium">{r.departmentName}</p></div><div><span className="t-caption text-tertiary">Work location</span><p className="text-sm font-medium">{r.locationName}</p></div><div><span className="t-caption text-tertiary">Default shift</span><p className="text-sm font-medium">{r.defaultShiftName||"Not assigned"}</p></div><div><span className="t-caption text-tertiary">Employment type</span><p className="text-sm font-medium capitalize">{r.employmentType}</p></div></div>}<div className="mt-4 flex flex-wrap justify-end gap-2"><button className="btn btn-outline btn-sm" disabled={reviewingRecommendation===r._id} onClick={()=>{const note=window.prompt("Reason for rejection (required)");if(note?.trim()){setReviewingRecommendation(r._id);void reviewRecommendation({recommendationId:r._id,decision:"rejected",note}).then(()=>setMessage("Recommendation rejected and supervisor notified in the status list.")).catch(err=>setError(err instanceof Error?err.message:"Unable to reject recommendation.")).finally(()=>setReviewingRecommendation(null));}}}>Reject</button><button className="btn btn-primary btn-sm" disabled={reviewingRecommendation===r._id} onClick={()=>{if(!window.confirm(`Approve ${r.firstName} ${r.lastName??""} and create the employee record?`))return;setReviewingRecommendation(r._id);void reviewRecommendation({recommendationId:r._id,decision:"approved"}).then(result=>setMessage(`Recommendation approved. Employee ${result.employeeCode} created.`)).catch(err=>setError(err instanceof Error?err.message:"Unable to approve recommendation.")).finally(()=>setReviewingRecommendation(null));}}>{reviewingRecommendation===r._id?"Processing…":"Approve & create employee"}</button></div></article>)}{recommendations.filter(r=>r.status==="pending_approval").length===0&&<p className="sub">No onboarding recommendations awaiting approval.</p>}</div></div>
    <form className="panel onboarding-panel" onSubmit={submit}>
      <div className="panel-head"><span className="t-h3">Employee details</span><span className="t-caption text-tertiary">Required fields marked *</span></div>
      <div className="panel-body">
        <div className="policy-form-grid">
          <label className="policy-field">First name *<input className="input" required value={firstName} onChange={e=>setFirstName(e.target.value)} /></label>
          <label className="policy-field">Last name<input className="input" value={lastName} onChange={e=>setLastName(e.target.value)} /></label>
          <label className="policy-field">Email<input className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
          <label className="policy-field">Phone number *<input className="input" required value={phone} onChange={e=>setPhone(e.target.value)} /></label>
          <label className="policy-field">Designation *<input className="input" required value={designation} onChange={e=>setDesignation(e.target.value)} /></label>
          <label className="policy-field">Date of birth *<input className="input" type="date" required max={indiaDateKey()} min="1900-01-01" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)} /></label>
          <label className="policy-field">Joining date *<input className="input" type="date" required value={joiningDate} onChange={e=>setJoiningDate(e.target.value)} /></label>
          <div className="onboarding-master-field"><CreatableSelect label="Department *" value={departmentId} options={options.departments.map(d=>({value:d._id,label:d.name}))} placeholder="Select department" required onChange={setDepartmentId} createLabel="Create department" onCreate={async name=>{const result=await createDepartment({name});setOptionMessage(`Department "${result.name}" created and selected.`);return {value:result.departmentId,label:result.name};}}/></div>
          <div className="onboarding-master-field"><CreatableSelect label="Work location *" value={locationId} options={options.locations.map(l=>({value:l._id,label:`${l.name}${l.locationType === "remote" ? " · Remote" : " · Physical"}`}))} placeholder="Select configured location" required onChange={setLocationId} createLabel="Create location draft" onCreate={async name=>{await createLocationDraft({name});setOptionMessage(`Location "${name}" created as a draft. Configure its type and activate it in Locations before assigning employees.`);return null;}}/><p className="t-caption text-tertiary">New locations remain inactive until configured and activated in Locations. Remote locations do not require an address or geofence.</p></div>
          <label className="policy-field">Default shift (optional)<select className="input" value={defaultShiftId} onChange={e=>setDefaultShiftId(e.target.value)}><option value="">No default shift yet</option>{options.shifts.map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
          <label className="policy-field">Employment type *<select className="input" value={employmentType} onChange={e=>setEmploymentType(e.target.value)}><option value="permanent">Permanent</option><option value="hourly">Hourly</option><option value="daily">Daily</option><option value="contract">Contract</option></select></label>
          <label className="policy-field">Employee status *<select className="input" value={status} onChange={e=>setStatus(e.target.value)}><option value="pending">Pending</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        </div>
        <div className="onboarding-link-box">
          <div><strong>Link an existing login account (optional)</strong><p className="t-caption text-tertiary">You can skip this and link the account later in User Management.</p></div>
          <label className="policy-field">Registered account<select className="input" value={userId} onChange={e=>setUserId(e.target.value)}><option value="">Leave unlinked</option>{unlinked.map(a=><option key={a._id} value={a._id}>{a.fullName||"Unnamed account"} · {a.email||"No email"}</option>)}</select></label>
        </div>
        {options.departments.length===0||options.locations.length===0?<p className="auth-error">Create an active department and a fully configured active work location before onboarding an employee.</p>:null}
        {optionMessage&&<p className="onboarding-success" role="status">{optionMessage}</p>}
        {error&&<p className="auth-error" role="alert">{error}</p>}
        {message&&<p className="onboarding-success" role="status"><CheckCircle2 size={16}/>{message}</p>}
        <div className="page-actions"><button className="btn btn-primary" type="submit" disabled={saving||!options.departments.length||!options.locations.length}><UserPlus size={16}/>{saving?"Creating…":"Create employee"}</button></div>
      </div>
    </form>
  </section>;
}
