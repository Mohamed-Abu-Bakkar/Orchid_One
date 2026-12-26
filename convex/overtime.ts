import {internalMutation,mutation,query} from "./_generated/server";import { paginationOptsValidator } from "convex/server";import {v} from "convex/values";import {requireAdmin,requireRole} from "./lib/auth";import { notifyEmployee } from "./lib/notifications";

const EMPLOYEE_CONFIRMATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
function validDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+"T00:00:00.000Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
export const listForAdmin = query({
  args: {
    fromDate: v.optional(v.string()),
    toDate: v.optional(v.string()),
    status: v.optional(v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    )),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await requireAdmin(ctx);
    if ((args.fromDate && !validDate(args.fromDate)) || (args.toDate && !validDate(args.toDate)) || (args.fromDate && args.toDate && args.fromDate > args.toDate)) {
      throw new Error("INVALID_OVERTIME_DATE_RANGE");
    }

    const pagination = await ctx.db.query("overtimeRequests")
      .withIndex("by_org_date", q =>
        q.eq("organizationId", user.organizationId)
          .gte("workDate", args.fromDate ?? "0000-01-01")
          .lte("workDate", args.toDate ?? "9999-12-31")
      )
      .order("desc")
      .filter(q => q.and(
        q.neq(q.field("status"), "awaiting_employee_confirmation"),
        q.neq(q.field("status"), "expired"),
        q.neq(q.field("reviewerNote"), "Employee declined the automatically detected overtime."),
        ...(args.status ? [q.eq(q.field("status"), args.status)] : [])
      ))
      .paginate(args.paginationOpts);

    const rows = await Promise.all(pagination.page.map(async request => {
      const employee = await ctx.db.get(request.employeeId);
      if (!employee || employee.organizationId !== user.organizationId) return null;
      return {
        _id: request._id,
        employeeCode: employee.employeeCode,
        employeeName: [employee.firstName, employee.lastName].filter(Boolean).join(" "),
        workDate: request.workDate,
        requestedMinutes: request.requestedMinutes,
        approvedMinutes: request.approvedMinutes,
        reviewedBy: request.reviewedBy ?? null,
        reviewedAt: request.reviewedAt ?? null,
        supervisorReviewedBy: request.supervisorReviewedBy ?? null,
        supervisorReviewedAt: request.supervisorReviewedAt ?? null,
        detectedMinutes: request.detectedMinutes,
        appliedMultiplier: request.appliedMultiplier,
        multiplierOverride: request.multiplierOverride,
        reason: request.reason,
        status: request.status,
        reviewerNote: request.reviewerNote,
        supervisorRecommendation: request.supervisorRecommendation,
        supervisorNote: request.supervisorNote,
        employeeConfirmedAt: request.employeeConfirmedAt,
        createdAt: request.createdAt,
      };
    }));
    return { rows: rows.filter(Boolean), isDone: pagination.isDone, continueCursor: pagination.continueCursor };
  },
});
export const expireUnconfirmedRequests = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - EMPLOYEE_CONFIRMATION_WINDOW_MS;
    const organizations = await ctx.db.query("organizations").collect();
    let expiredCount = 0;
    for (const organization of organizations) {
      const pending = await ctx.db.query("overtimeRequests")
        .withIndex("by_org_status", q => q.eq("organizationId", organization._id).eq("status", "awaiting_employee_confirmation"))
        .take(500);
      for (const request of pending) {
        if (request.createdAt > cutoff) continue;
        await ctx.db.patch(request._id, { status: "expired", reviewedAt: now, reviewerNote: "Employee confirmation window expired after 7 days." });
        await notifyEmployee(ctx, request.organizationId, request.employeeId, "Overtime confirmation expired", `${request.workDate} · The 7-day confirmation period ended. This request was not sent for management approval.`);
        await ctx.db.insert("auditLogs", { organizationId: request.organizationId, action: "overtime.employee_confirmation_expired", entityType: "overtimeRequest", entityId: String(request._id), metadata: { workDate: request.workDate, requestedMinutes: request.requestedMinutes, expiredAt: now }, createdAt: now });
        expiredCount++;
      }
    }
    return { expiredCount };
  },
});

export const submitRequest=mutation({args:{employeeId:v.id("employees"),workDate:v.string(),requestedMinutes:v.number(),reason:v.string()},handler:async(ctx,args)=>{
 const user=await requireRole(ctx,["superadmin"]);if(!validDate(args.workDate)||!Number.isSafeInteger(args.requestedMinutes)||args.requestedMinutes<=0||!args.reason.trim()||args.reason.trim().length>1000)throw new Error("INVALID_OVERTIME_REQUEST");
 const employee=await ctx.db.get(args.employeeId);if(!employee||employee.organizationId!==user.organizationId||employee.status!=="active"||employee.employmentType!=="hourly")throw new Error("ACTIVE_HOURLY_EMPLOYEE_REQUIRED");
 const prior=await ctx.db.query("overtimeRequests").withIndex("by_employee_date",q=>q.eq("employeeId",employee._id).eq("workDate",args.workDate)).collect();
 if(prior.some(r=>r.status==="pending"||r.status==="awaiting_employee_confirmation"))throw new Error("PENDING_OVERTIME_REQUEST_EXISTS");
 const now=Date.now();const id=await ctx.db.insert("overtimeRequests",{organizationId:user.organizationId,employeeId:employee._id,workDate:args.workDate,requestedMinutes:args.requestedMinutes,detectedMinutes:args.requestedMinutes,reason:args.reason.trim(),status:"awaiting_employee_confirmation",createdAt:now,submittedBy:user._id});
 await ctx.db.insert("auditLogs",{organizationId:user.organizationId,actorUserId:user._id,action:"overtime.awaiting_employee_confirmation",entityType:"overtimeRequest",entityId:String(id),metadata:{employeeCode:employee.employeeCode,workDate:args.workDate,requestedMinutes:args.requestedMinutes},createdAt:now});return id;
}});
export const updateRequestedMinutes = mutation({
 args: { requestId: v.id("overtimeRequests"), requestedMinutes: v.number() },
 handler: async (ctx, args) => {
  const user = await requireRole(ctx, ["supervisor"]);
  const request = await ctx.db.get(args.requestId);
  if (!request || request.organizationId !== user.organizationId) throw new Error("OVERTIME_REQUEST_NOT_FOUND");
  if (request.status !== "pending" || request.supervisorRecommendation) throw new Error("OVERTIME_MINUTES_LOCKED");
  if (!Number.isSafeInteger(args.requestedMinutes) || args.requestedMinutes <= 0 || args.requestedMinutes > (request.detectedMinutes ?? request.requestedMinutes)) throw new Error("INVALID_OVERTIME_MINUTES");
  const previousMinutes = request.requestedMinutes;
  if (previousMinutes === args.requestedMinutes) return { updated: false };
  const now = Date.now();
  await ctx.db.patch(request._id, { requestedMinutes: args.requestedMinutes });
  await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "overtime.minutes_adjusted_by_supervisor", entityType: "overtimeRequest", entityId: String(request._id), metadata: { previousMinutes, requestedMinutes: args.requestedMinutes, detectedMinutes: request.detectedMinutes ?? null }, createdAt: now });
  return { updated: true, previousMinutes, requestedMinutes: args.requestedMinutes };
 }
});

export const recommend=mutation({args:{requestId:v.id("overtimeRequests"),decision:v.union(v.literal("approved"),v.literal("rejected")),note:v.optional(v.string())},handler:async(ctx,args)=>{const user=await requireRole(ctx,["supervisor"]);const r=await ctx.db.get(args.requestId);if(!r||r.organizationId!==user.organizationId)throw new Error("OVERTIME_REQUEST_NOT_FOUND");if(r.status!=="pending")throw new Error("OVERTIME_REQUEST_ALREADY_DECIDED");if(args.decision==="rejected"&&!args.note?.trim())throw new Error("REJECTION_REASON_REQUIRED");await ctx.db.patch(r._id,{supervisorRecommendation:args.decision,supervisorReviewedBy:user._id,supervisorReviewedAt:Date.now(),supervisorNote:args.note?.trim()||undefined});await ctx.db.insert("auditLogs",{organizationId:user.organizationId,actorUserId:user._id,action:"overtime.recommended",entityType:"overtimeRequest",entityId:String(r._id),metadata:{recommendation:args.decision,note:args.note?.trim()||null},createdAt:Date.now()});return {recommended:true};}});
export const decide=mutation({args:{requestId:v.id("overtimeRequests"),decision:v.union(v.literal("approved"),v.literal("rejected")),approvedMinutes:v.optional(v.number()),multiplierOverride:v.optional(v.number()),note:v.optional(v.string())},handler:async(ctx,args)=>{const user=await requireRole(ctx,["superadmin","admin"]);const r=await ctx.db.get(args.requestId);if(!r||r.organizationId!==user.organizationId)throw new Error("OVERTIME_REQUEST_NOT_FOUND");if(r.status!=="pending")throw new Error("OVERTIME_REQUEST_ALREADY_DECIDED");if(!r.supervisorRecommendation)throw new Error("SUPERVISOR_REVIEW_REQUIRED");const e=await ctx.db.get(r.employeeId);if(!e||e.organizationId!==user.organizationId)throw new Error("OVERTIME_EMPLOYEE_NOT_FOUND");if(args.decision==="rejected"&&!args.note?.trim())throw new Error("REJECTION_REASON_REQUIRED");const approved=args.approvedMinutes??r.requestedMinutes;if(args.decision==="approved"&&(!Number.isSafeInteger(approved)||approved<0||approved>r.requestedMinutes))throw new Error("INVALID_APPROVED_OVERTIME_MINUTES");if(args.multiplierOverride!==undefined&&(!Number.isFinite(args.multiplierOverride)||args.multiplierOverride<1||args.multiplierOverride>10))throw new Error("INVALID_OVERTIME_MULTIPLIER");const rate=await ctx.db.query("wageRates").withIndex("by_employee_effective",q=>q.eq("employeeId",e._id).lte("effectiveFrom",r.workDate)).order("desc").first();const validRate=rate&&rate.organizationId===user.organizationId&&rate.employmentType==="hourly"&&(!rate.effectiveTo||rate.effectiveTo>=r.workDate)?rate:null;if(args.decision==="approved"&&!validRate)throw new Error("HOURLY_RATE_NOT_CONFIGURED");const baseMultiplier=validRate?.overtimeMultiplier??1;const appliedMultiplier=args.multiplierOverride??baseMultiplier;const now=Date.now();await ctx.db.patch(r._id,{status:args.decision,...(args.decision==="approved"?{approvedMinutes:approved,multiplierSnapshot:baseMultiplier,multiplierOverride:args.multiplierOverride,appliedMultiplier,rateSnapshotPaise:validRate!.amountPaise}:{}),reviewerNote:args.note?.trim()||undefined,reviewedBy:user._id,reviewedAt:now});await notifyEmployee(ctx,user.organizationId,e._id,args.decision==="approved"?"Overtime approved":"Overtime rejected",`${r.workDate} · ${args.decision==="approved"?approved+" minutes approved":(args.note?.trim()||"Request rejected")}`);await ctx.db.insert("auditLogs",{organizationId:user.organizationId,actorUserId:user._id,action:args.decision==="approved"?"overtime.approved":"overtime.rejected",entityType:"overtimeRequest",entityId:String(r._id),metadata:{employeeCode:e.employeeCode,workDate:r.workDate,requestedMinutes:r.requestedMinutes,approvedMinutes:args.decision==="approved"?approved:null,configuredMultiplier:args.decision==="approved"?baseMultiplier:null,multiplierOverride:args.multiplierOverride??null,appliedMultiplier:args.decision==="approved"?appliedMultiplier:null,ratePaise:args.decision==="approved"?validRate!.amountPaise:null,note:args.note?.trim()||null},createdAt:now});return {reviewed:true,decision:args.decision,approvedMinutes:args.decision==="approved"?approved:undefined,appliedMultiplier:args.decision==="approved"?appliedMultiplier:undefined};}});

export const pendingManagementCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireAdmin(ctx);
    const requests = await ctx.db.query("overtimeRequests")
      .withIndex("by_org_status", q => q.eq("organizationId", user.organizationId).eq("status", "pending"))
      .collect();
    return requests.filter(request => request.reviewerNote !== "Employee declined the automatically detected overtime.").length;
  },
});
