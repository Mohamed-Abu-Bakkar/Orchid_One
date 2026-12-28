import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { requireAdmin, requireRole, requireOrganizationAdmin } from "./lib/auth";
import { ORCHID_TIME_ZONE } from "./timezone";
import { calculateShiftWorkBuckets, getShiftWindow } from "./attendanceTimePolicy";

const componentCategory = v.union(v.literal("earning"), v.literal("deduction"));
const compensationLine = v.object({
  componentId: v.id("salaryComponents"),
  amountPaise: v.number(),
  reason: v.optional(v.string()),
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireAdmin(ctx);
    const [employees, components] = await Promise.all([
      ctx.db.query("employees").withIndex("by_org_status", q => q.eq("organizationId", user.organizationId).eq("status", "active")).collect(),
      ctx.db.query("salaryComponents").withIndex("by_org", q => q.eq("organizationId", user.organizationId)).collect(),
    ]);
    const permanentEmployees = employees.filter(employee => employee.employmentType === "permanent");
    const compensation = await Promise.all(permanentEmployees.map(employee =>
      ctx.db.query("employeeCompensation").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id)).order("desc").collect()
    ));
    const departments = await Promise.all([...new Set(permanentEmployees.map(e => e.departmentId))].map(id => ctx.db.get(id)));
    const departmentNames = new Map(departments.filter(Boolean).map(d => [d!._id, d!.name]));
    return {
      employees: permanentEmployees.map(employee => ({
        _id: employee._id,
        employeeCode: employee.employeeCode,
        firstName: employee.firstName,
        lastName: employee.lastName ?? "",
        departmentName: departmentNames.get(employee.departmentId) ?? "—",
        compensation: compensation[permanentEmployees.indexOf(employee)].map(record => ({
          _id: record._id,
          effectiveFrom: record.effectiveFrom,
          fixedMonthlyAmountPaise: record.fixedMonthlyAmountPaise,
          components: record.components,
          createdAt: record.createdAt,
        })),
      })),
      components: components.sort((a,b) => a.name.localeCompare(b.name)),
    };
  },
});

export const createSalaryComponent = mutation({
  args: { name: v.string(), code: v.string(), category: componentCategory },
  handler: async (ctx, args) => {
    const user = await requireOrganizationAdmin(ctx);
    const name = args.name.trim();
    const code = args.code.trim().toUpperCase().replace(/\s+/g, "_");
    if (!name || name.length > 80) throw new Error("INVALID_COMPONENT_NAME");
    if (!/^[A-Z0-9_]{2,24}$/.test(code)) throw new Error("INVALID_COMPONENT_CODE");
    const existing = await ctx.db.query("salaryComponents").withIndex("by_org", q => q.eq("organizationId", user.organizationId)).collect();
    if (existing.some(item => item.code === code || item.name.toLowerCase() === name.toLowerCase())) throw new Error("DUPLICATE_COMPONENT");
    const now = Date.now();
    const id = await ctx.db.insert("salaryComponents", { organizationId: user.organizationId, name, code, category: args.category, isActive: true, createdBy: user._id, createdAt: now, updatedAt: now });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "salary_component.created", entityType: "salaryComponent", entityId: id, metadata: { name, code, category: args.category }, createdAt: now });
    return id;
  },
});

export const setSalaryComponentActive = mutation({
  args: { componentId: v.id("salaryComponents"), isActive: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireOrganizationAdmin(ctx);
    const component = await ctx.db.get(args.componentId);
    if (!component || component.organizationId !== user.organizationId) throw new Error("COMPONENT_NOT_FOUND");
    if (component.isActive === args.isActive) return;
    const now = Date.now();
    await ctx.db.patch(component._id, { isActive: args.isActive, updatedAt: now });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: args.isActive ? "salary_component.activated" : "salary_component.archived", entityType: "salaryComponent", entityId: component._id, metadata: { name: component.name }, createdAt: now });
  },
});

export const updateSalaryComponent = mutation({
  args: { componentId: v.id("salaryComponents"), name: v.string(), code: v.string(), category: componentCategory },
  handler: async (ctx, args) => {
    const user = await requireOrganizationAdmin(ctx);
    const component = await ctx.db.get(args.componentId);
    if (!component || component.organizationId !== user.organizationId) throw new Error("COMPONENT_NOT_FOUND");
    const name = args.name.trim();
    const code = args.code.trim().toUpperCase().replace(/\\s+/g, "_");
    if (!name || name.length > 80) throw new Error("INVALID_COMPONENT_NAME");
    if (!/^[A-Z0-9_]{2,24}$/.test(code)) throw new Error("INVALID_COMPONENT_CODE");
    const all = await ctx.db.query("salaryComponents").withIndex("by_org", q => q.eq("organizationId", user.organizationId)).collect();
    if (all.some(item => item._id !== component._id && (item.code === code || item.name.toLowerCase() === name.toLowerCase()))) throw new Error("DUPLICATE_COMPONENT");
    await ctx.db.patch(component._id, { name, code, category: args.category, updatedAt: Date.now() });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "salary_component.updated", entityType: "salaryComponent", entityId: component._id, metadata: { previousName: component.name, previousCode: component.code, previousCategory: component.category, name, code, category: args.category }, createdAt: Date.now() });
    return component._id;
  },
});

export const saveEmployeeCompensation = mutation({
  args: {
    employeeId: v.id("employees"),
    effectiveFrom: v.string(),
    fixedMonthlyAmountPaise: v.optional(v.number()),
    components: v.array(compensationLine),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganizationAdmin(ctx);
    const effectiveDate = new Date(args.effectiveFrom + "T00:00:00.000Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.effectiveFrom) || Number.isNaN(effectiveDate.getTime()) || effectiveDate.toISOString().slice(0, 10) !== args.effectiveFrom) throw new Error("INVALID_EFFECTIVE_DATE");
    const employee = await ctx.db.get(args.employeeId);
    if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "permanent") throw new Error("PERMANENT_EMPLOYEE_REQUIRED");
    if (employee.status !== "active") throw new Error("EMPLOYEE_NOT_ACTIVE");
    if (args.fixedMonthlyAmountPaise !== undefined && (!Number.isSafeInteger(args.fixedMonthlyAmountPaise) || args.fixedMonthlyAmountPaise < 0)) throw new Error("INVALID_FIXED_AMOUNT");
    if (args.fixedMonthlyAmountPaise === undefined && args.components.length === 0) throw new Error("COMPENSATION_REQUIRED");
    const seen = new Set<string>();
    for (const line of args.components) {
      if (!Number.isSafeInteger(line.amountPaise) || line.amountPaise < 0) throw new Error("INVALID_COMPONENT_AMOUNT");
      if (seen.has(line.componentId)) throw new Error("DUPLICATE_COMPONENT_LINE");
      seen.add(line.componentId);
      const component = await ctx.db.get(line.componentId);
      if (!component || component.organizationId !== user.organizationId || !component.isActive) throw new Error("INVALID_SALARY_COMPONENT");
      if (component.category === "deduction" && !line.reason?.trim()) throw new Error("DEDUCTION_REASON_REQUIRED");
    }
    const prior = await ctx.db.query("employeeCompensation").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).eq("effectiveFrom", args.effectiveFrom)).first();
    if (prior) throw new Error("COMPENSATION_EFFECTIVE_DATE_EXISTS");
    const now = Date.now();
    const id = await ctx.db.insert("employeeCompensation", {
      organizationId: user.organizationId,
      employeeId: employee._id,
      effectiveFrom: args.effectiveFrom,
      fixedMonthlyAmountPaise: args.fixedMonthlyAmountPaise,
      components: args.components,
      createdBy: user._id,
      createdAt: now,
    });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "employee_compensation.created", entityType: "employeeCompensation", entityId: id, metadata: { employeeCode: employee.employeeCode, effectiveFrom: args.effectiveFrom, componentCount: args.components.length }, createdAt: now });
    return id;
  },
});


export const updateEmployeeCompensation = mutation({
  args: { compensationId: v.id("employeeCompensation"), effectiveFrom: v.string(), fixedMonthlyAmountPaise: v.optional(v.number()), components: v.array(compensationLine) },
  handler: async (ctx, args) => {
    const user = await requireOrganizationAdmin(ctx);
    if (!validDate(args.effectiveFrom)) throw new Error("INVALID_EFFECTIVE_DATE");
    const record = await ctx.db.get(args.compensationId);
    if (!record || record.organizationId !== user.organizationId) throw new Error("COMPENSATION_NOT_FOUND");
    const employee = await ctx.db.get(record.employeeId);
    if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "permanent") throw new Error("PERMANENT_EMPLOYEE_REQUIRED");
    if (args.fixedMonthlyAmountPaise !== undefined && (!Number.isSafeInteger(args.fixedMonthlyAmountPaise) || args.fixedMonthlyAmountPaise < 0)) throw new Error("INVALID_FIXED_AMOUNT");
    if (args.fixedMonthlyAmountPaise === undefined && args.components.length === 0) throw new Error("COMPENSATION_REQUIRED");
    const duplicateDate = await ctx.db.query("employeeCompensation").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).eq("effectiveFrom", args.effectiveFrom)).first();
    if (duplicateDate && duplicateDate._id !== record._id) throw new Error("COMPENSATION_EFFECTIVE_DATE_EXISTS");
    const seen = new Set<string>();
    for (const line of args.components) {
      if (!Number.isSafeInteger(line.amountPaise) || line.amountPaise < 0 || seen.has(line.componentId)) throw new Error("INVALID_COMPONENT_AMOUNT");
      seen.add(line.componentId);
      const component = await ctx.db.get(line.componentId);
      if (!component || component.organizationId !== user.organizationId) throw new Error("INVALID_SALARY_COMPONENT");
      if (component.category === "deduction" && !line.reason?.trim()) throw new Error("DEDUCTION_REASON_REQUIRED");
    }
    await ctx.db.patch(record._id, { effectiveFrom: args.effectiveFrom, fixedMonthlyAmountPaise: args.fixedMonthlyAmountPaise, components: args.components });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "employee_compensation.updated", entityType: "employeeCompensation", entityId: record._id, metadata: { employeeCode: employee.employeeCode, previousEffectiveFrom: record.effectiveFrom, effectiveFrom: args.effectiveFrom, previousFixedMonthlyAmountPaise: record.fixedMonthlyAmountPaise ?? null, fixedMonthlyAmountPaise: args.fixedMonthlyAmountPaise ?? null }, createdAt: Date.now() });
    return record._id;
  },
});

// Hourly wage configuration and daily payable-hours review.
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateStartUtc(value: string, timeZone: string) {
  const [year, month, day] = value.split("-").map(Number);
  let guess = Date.UTC(year, month - 1, day);
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23" }).formatToParts(new Date(guess));
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    const represented = Date.UTC(Number(values.year), Number(values.month)-1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
    const diff = represented - Date.UTC(year, month-1, day);
    if (!diff) break;
    guess -= diff;
  }
  return guess;
}

export const hourlyAdminData = query({
  args: { fromDate: v.string(), toDate: v.string(), page: v.optional(v.number()), pageSize: v.optional(v.number()), overtimeFilter: v.optional(v.union(v.literal("all"), v.literal("overtime_only"), v.literal("awaiting_supervisor"), v.literal("awaiting_admin"), v.literal("approved"), v.literal("rejected"), v.literal("no_overtime"))) },
  handler: async (ctx, args) => {
    const user = await requireAdmin(ctx);
    const page = args.page ?? 1;
    const pageSize = args.pageSize ?? 10;
    const overtimeFilter = args.overtimeFilter ?? "all";
    if (!Number.isSafeInteger(page) || page < 1 || ![10, 25, 50].includes(pageSize)) throw new Error("INVALID_HOURLY_PAGE");
    if (!validDate(args.fromDate) || !validDate(args.toDate) || args.fromDate > args.toDate) throw new Error("INVALID_WAGE_DATE_RANGE");
    if ((Date.parse(args.toDate + "T00:00:00Z") - Date.parse(args.fromDate + "T00:00:00Z")) / 86400000 > 30) throw new Error("WAGE_RANGE_LIMIT_31_DAYS");
    const org = await ctx.db.get(user.organizationId);
    if (!org) throw new Error("ORGANIZATION_NOT_FOUND");
    const hourlyEmployees = await ctx.db.query("employees").withIndex("by_org_status", q => q.eq("organizationId", user.organizationId).eq("status", "active")).collect();
    const employees = hourlyEmployees.filter(e => e.employmentType === "hourly");
    const previousDate = new Date(Date.parse(args.fromDate + "T00:00:00Z") - 86400000).toISOString().slice(0,10);
    const twoDaysAfterToDate = new Date(Date.parse(args.toDate + "T00:00:00Z") + 2 * 86400000).toISOString().slice(0,10);
    const [rateSets, reviews, events, overtimeRequests] = await Promise.all([
      Promise.all(employees.map(employee => ctx.db.query("wageRates").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id)).collect())),
      ctx.db.query("hourlyWageReviews").withIndex("by_org_date", q => q.eq("organizationId", user.organizationId).gte("workDate", args.fromDate).lte("workDate", args.toDate)).take(5001),
      ctx.db.query("attendanceEvents").withIndex("by_org_time", q => q.eq("organizationId", user.organizationId).gte("receivedAt", dateStartUtc(previousDate, ORCHID_TIME_ZONE)).lt("receivedAt", dateStartUtc(twoDaysAfterToDate, ORCHID_TIME_ZONE))).take(5001),
      ctx.db.query("overtimeRequests").withIndex("by_org_date", q => q.eq("organizationId", user.organizationId).gte("workDate", args.fromDate).lte("workDate", args.toDate)).take(5001),
    ]);
    const employeeMap = new Map(employees.map(e => [String(e._id), e]));
    const employeeRates = rateSets.flat().filter(rate => rate.organizationId === user.organizationId && rate.employmentType === "hourly" && rate.employeeId && employeeMap.has(String(rate.employeeId)));
    const latestRates = new Map<string, typeof employeeRates[number]>();
    for (const rate of employeeRates) {
      const key = String(rate.employeeId);
      const current = latestRates.get(key);
      if ((!current || rate.effectiveFrom > current.effectiveFrom) && rate.effectiveFrom <= args.toDate && (!rate.effectiveTo || rate.effectiveTo >= args.fromDate)) latestRates.set(key, rate);
    }
    const localDateTime = (timestamp: number) => {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: ORCHID_TIME_ZONE, year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23" }).formatToParts(new Date(timestamp));
      const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return { date: values.year + "-" + values.month + "-" + values.day, minute: Number(values.hour) * 60 + Number(values.minute) };
    };
    const eventGroups = new Map<string, any[]>();
    const employeeEvents = new Map<string, any[]>();
    for (const event of events) {
      const employeeId = String(event.employeeId);
      if (!employeeMap.has(employeeId)) continue;
      const list = employeeEvents.get(employeeId) ?? [];
      list.push(event);
      employeeEvents.set(employeeId, list);
    }
    // Attribute every event in an open attendance session to the check-in's
    // work date. This keeps an overnight shift's next-day break/checkout with
    // its originating shift, including a system checkout at the following midnight.
    for (const [employeeId, employeeDayEvents] of employeeEvents) {
      employeeDayEvents.sort((a, b) => a.receivedAt - b.receivedAt);
      let activeWorkDate: string | null = null;
      for (const event of employeeDayEvents) {
        const localDate = localDateTime(event.receivedAt).date;
        if (event.eventType === "check_in" && event.reviewStatus !== "rejected") {
          if (activeWorkDate === null) activeWorkDate = localDate;
        }
        const workDate = activeWorkDate ?? localDate;
        if (workDate >= args.fromDate && workDate <= args.toDate) {
          const key = employeeId + ":" + workDate;
          const group = eventGroups.get(key) ?? [];
          group.push(event);
          eventGroups.set(key, group);
        }
        if (event.eventType === "check_out" && event.reviewStatus !== "rejected") {
          activeWorkDate = null;
        }
      }
    }
    const reviewMap = new Map(reviews.map(review => [String(review.employeeId) + ":" + review.workDate, review]));
    const overtimeMap = new Map<string, typeof overtimeRequests>();
    for (const request of overtimeRequests) { const key = String(request.employeeId) + ":" + request.workDate; const list = overtimeMap.get(key) ?? []; list.push(request); overtimeMap.set(key, list); }
    const reviewerIds = [...new Set(overtimeRequests.flatMap(request => [request.reviewedBy, request.supervisorReviewedBy]).filter(Boolean).map(String))];
    const reviewerUsers = await Promise.all(reviewerIds.map(id => ctx.db.get(id as Id<"users">)));
    const reviewerMap = new Map(reviewerUsers.filter(Boolean).map(reviewer => [String(reviewer!._id), { name: reviewer!.fullName, role: reviewer!.role }]));
    const rows: any[] = [];
    let awaitingSupervisorCount = 0;
    let awaitingAdminCount = 0;
    let approvedOvertimeMinutesTotal = 0;
    let rejectedOvertimeCount = 0;
    for (const [key, dayEvents] of eventGroups) {
      const [employeeId, workDate] = key.split(":");
      const employee = employeeMap.get(employeeId);
      if (!employee) continue;
      dayEvents.sort((a,b) => a.receivedAt - b.receivedAt);
      let openIn: number | null = null, openBreak: number | null = null;
      let attendanceMs = 0, breakMs = 0, incomplete = false, pendingPunchReview = false;
      for (const event of dayEvents) {
        if (event.reviewStatus === "pending") pendingPunchReview = true;
        if (event.eventType === "check_in") {
          if (openIn !== null) incomplete = true;
          else openIn = event.receivedAt;
        } else if (event.eventType === "check_out") {
          if (openIn === null) incomplete = true;
          else { attendanceMs += Math.max(0, event.receivedAt - openIn); openIn = null; }
        } else if (event.eventType === "break_start") {
          if (openBreak !== null) incomplete = true;
          else openBreak = event.receivedAt;
        } else if (event.eventType === "break_end") {
          if (openBreak === null) incomplete = true;
          else { breakMs += Math.max(0, event.receivedAt - openBreak); openBreak = null; }
        }
      }
      if (openIn !== null || openBreak !== null) incomplete = true;
      const attendanceMinutes = Math.floor(attendanceMs / 60000);
      const breakMinutes = Math.floor(breakMs / 60000);
      const assignments = await ctx.db.query("shiftAssignments")
        .withIndex("by_employee_date", q => q.eq("employeeId", employee._id).eq("workDate", workDate)).collect();
      const shiftId = assignments.length === 1 ? assignments[0].shiftId : assignments.length === 0 ? employee.defaultShiftId : null;
      const shift = shiftId ? await ctx.db.get(shiftId) : null;
      const validShift = assignments.length <= 1 && shift && shift.organizationId === user.organizationId && shift.isActive &&
        shift.startMinute >= 0 && shift.startMinute < 1440 && shift.endMinute >= 0 && shift.endMinute <= 1440 && shift.startMinute !== shift.endMinute;
      const shiftWindow = validShift ? getShiftWindow(dateStartUtc(workDate, ORCHID_TIME_ZONE), shift.startMinute, shift.endMinute) : null;
      const shiftStartAt = shiftWindow?.startAt;
      const shiftEndAt = shiftWindow?.endAt;
      const buckets = !incomplete && !pendingPunchReview
        ? calculateShiftWorkBuckets(dayEvents, shiftStartAt, shiftEndAt)
        : { totalWorkMinutes: 0, breakMinutes: 0, regularMinutes: 0, overtimeMinutes: 0 };
      const review = reviewMap.get(key);
      const dayOvertimeRequests = (overtimeMap.get(key) ?? []).filter(request => request.status !== "awaiting_employee_confirmation" && request.status !== "expired" && request.reviewerNote !== "Employee declined the automatically detected overtime.");
      for (const request of dayOvertimeRequests) {
        if (request.status === "pending" && request.supervisorRecommendation) awaitingAdminCount++;
        else if (request.status === "pending") awaitingSupervisorCount++;
        else if (request.status === "approved") approvedOvertimeMinutesTotal += request.approvedMinutes ?? 0;
        else if (request.status === "rejected") rejectedOvertimeCount++;
      }
      const approvedOvertimeMinutes = dayOvertimeRequests.filter(request => request.status === "approved").reduce((sum, request) => sum + (request.approvedMinutes ?? 0), 0);
      const pendingOvertimeMinutes = dayOvertimeRequests.filter(request => request.status === "pending").reduce((sum, request) => sum + request.requestedMinutes, 0);
      const rate = employeeRates.filter(item => String(item.employeeId) === employeeId && item.effectiveFrom <= workDate && (!item.effectiveTo || item.effectiveTo >= workDate)).sort((a,b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      const regularMinutes = buckets.regularMinutes;
      rows.push({
        employeeId: employee._id, employeeCode: employee.employeeCode,
        employeeName: [employee.firstName, employee.lastName].filter(Boolean).join(" "),
        departmentId: employee.departmentId, workDate, attendanceMinutes,
        breakMinutes: validShift ? buckets.breakMinutes : breakMinutes,
        automaticBreakMinutes: validShift ? buckets.breakMinutes : 0,
        firstCheckInAt: dayEvents.find(event => event.eventType === "check_in")?.receivedAt ?? null,
        lastCheckOutAt: [...dayEvents].reverse().find(event => event.eventType === "check_out")?.receivedAt ?? null,
        systemGeneratedCheckout: [...dayEvents].reverse().find(event => event.eventType === "check_out")?.systemGenerated ?? false,
        recordedWorkMinutes: Math.max(0, attendanceMinutes - breakMinutes),
        shiftName: validShift ? shift.name : null,
        shiftStartMinute: validShift ? shift.startMinute : null,
        shiftEndMinute: validShift ? shift.endMinute : null,
        shiftOvernight: shiftWindow?.isOvernight ?? false,
        maxRegularMinutes: validShift ? buckets.regularMinutes : 0,
        shiftIssue: assignments.length > 1 ? "Multiple shifts assigned" : !validShift ? "No valid shift assigned" : null,
        incomplete, pendingPunchReview, approvedOvertimeMinutes, pendingOvertimeMinutes, overtimeRequestCount: dayOvertimeRequests.length,
        overtimeRequests: dayOvertimeRequests
          .filter(request => request.status !== "awaiting_employee_confirmation" && request.status !== "expired" && request.reviewerNote !== "Employee declined the automatically detected overtime.")
          .map(request => ({
            _id: request._id,
            requestedMinutes: request.requestedMinutes,
            approvedMinutes: request.approvedMinutes,
            status: request.status,
            reason: request.reason,
            supervisorRecommendation: request.supervisorRecommendation,
            supervisorNote: request.supervisorNote,
            reviewerNote: request.reviewerNote,
            appliedMultiplier: request.appliedMultiplier,
            supervisorReviewer: request.supervisorReviewedBy ? reviewerMap.get(String(request.supervisorReviewedBy)) ?? null : null,
            finalReviewer: request.reviewedBy ? reviewerMap.get(String(request.reviewedBy)) ?? null : null,
            supervisorReviewedAt: request.supervisorReviewedAt ?? null,
            reviewedAt: request.reviewedAt ?? null,
          })),
        review: review ? { _id: review._id, status: review.status, maxEligibleRegularMinutes: review.maxEligibleRegularMinutes ?? null, suggestedRegularMinutes: review.suggestedRegularMinutes, suggestedOvertimeMinutes: review.suggestedOvertimeMinutes, supervisorReason: review.supervisorReason, approvedRegularMinutes: review.approvedRegularMinutes, approvedOvertimeMinutes: review.approvedOvertimeMinutes, reviewerNote: review.reviewerNote, reviewedAt: review.reviewedAt, reviewerName: review.reviewedBy ? ((await ctx.db.get(review.reviewedBy))?.fullName ?? null) : null } : null,
        ratePaise: rate?.amountPaise ?? null, overtimeMultiplier: rate?.overtimeMultiplier ?? null,
        regularEarningsPaise: rate && !incomplete && !pendingPunchReview && validShift ? Math.round(regularMinutes * rate.amountPaise / 60) : null,
        overtimeEarningsPaise: rate ? dayOvertimeRequests.filter(request => request.status === "approved").reduce((sum, request) => sum + Math.round((request.approvedMinutes ?? 0) * (request.rateSnapshotPaise ?? rate.amountPaise) / 60 * (request.appliedMultiplier ?? 1)), 0) : null,
      });
    }
    const departments = await Promise.all([...new Set(employees.map(e => e.departmentId))].map(id => ctx.db.get(id)));
    const names = new Map(departments.filter(Boolean).map(d => [String(d!._id), d!.name]));
    const filteredRows = rows.filter(row => {
      const requests = row.overtimeRequests as Array<{ status: string; supervisorRecommendation?: string }>;
      if (overtimeFilter === "overtime_only") return requests.length > 0;
      if (overtimeFilter === "awaiting_supervisor") return requests.some(request => request.status === "pending" && !request.supervisorRecommendation);
      if (overtimeFilter === "awaiting_admin") return requests.some(request => request.status === "pending" && Boolean(request.supervisorRecommendation));
      if (overtimeFilter === "approved") return requests.some(request => request.status === "approved");
      if (overtimeFilter === "rejected") return requests.some(request => request.status === "rejected");
      if (overtimeFilter === "no_overtime") return requests.length === 0;
      return true;
    });
    return {
      employees: employees.map(employee => ({ _id: employee._id, employeeCode: employee.employeeCode, name: [employee.firstName, employee.lastName].filter(Boolean).join(" "), departmentName: names.get(String(employee.departmentId)) ?? "—", rate: latestRates.get(String(employee._id)) ? { amountPaise: latestRates.get(String(employee._id))!.amountPaise, overtimeMultiplier: latestRates.get(String(employee._id))!.overtimeMultiplier, effectiveFrom: latestRates.get(String(employee._id))!.effectiveFrom } : null })),
      overtimeStats: { awaitingSupervisorCount, awaitingAdminCount, approvedOvertimeMinutes: approvedOvertimeMinutesTotal, rejectedOvertimeCount },
      rows: filteredRows.sort((a,b) => b.workDate.localeCompare(a.workDate) || a.employeeName.localeCompare(b.employeeName)).slice((page - 1) * pageSize, page * pageSize),
      totalCount: filteredRows.length,
      totalPayableMinutes: rows.reduce((sum, row) => sum + row.maxRegularMinutes, 0),
      totalEarningsPaise: rows.reduce((sum, row) => sum + (row.regularEarningsPaise ?? 0), 0),
      reviewCount: rows.filter(row => row.incomplete || row.shiftIssue || row.pendingPunchReview).length,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(rows.length / pageSize)),
      truncated: events.length > 5000 || reviews.length > 5000 || overtimeRequests.length > 5000,
      timezone: ORCHID_TIME_ZONE,
    };
  },
});

export const saveHourlyRate = mutation({
  args: { employeeId: v.id("employees"), amountPaise: v.number(), overtimeMultiplier: v.number(), effectiveFrom: v.string() },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["superadmin", "admin"]);
    if (!validDate(args.effectiveFrom) || !Number.isSafeInteger(args.amountPaise) || args.amountPaise <= 0 || !Number.isFinite(args.overtimeMultiplier) || args.overtimeMultiplier < 1 || args.overtimeMultiplier > 10) throw new Error("INVALID_HOURLY_RATE");
    const employee = await ctx.db.get(args.employeeId);
    if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "hourly" || employee.status !== "active") throw new Error("ACTIVE_HOURLY_EMPLOYEE_REQUIRED");
    const existing = await ctx.db.query("wageRates").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).eq("effectiveFrom", args.effectiveFrom)).first();
    if (existing) throw new Error("WAGE_RATE_EFFECTIVE_DATE_EXISTS");
    const now = Date.now();
    const id = await ctx.db.insert("wageRates", { organizationId: user.organizationId, employeeId: employee._id, employmentType: "hourly", amountPaise: args.amountPaise, overtimeMultiplier: args.overtimeMultiplier, effectiveFrom: args.effectiveFrom, approvedBy: user._id, createdAt: now });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "hourly_wage_rate.created", entityType: "wageRate", entityId: String(id), metadata: { employeeCode: employee.employeeCode, amountPaise: args.amountPaise, overtimeMultiplier: args.overtimeMultiplier, effectiveFrom: args.effectiveFrom }, createdAt: now });
    return id;
  },
});

export const updateHourlyRate = mutation({
  args: { rateId: v.id("wageRates"), amountPaise: v.number(), overtimeMultiplier: v.number(), effectiveFrom: v.string() },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["superadmin", "admin"]);
    if (!validDate(args.effectiveFrom) || !Number.isSafeInteger(args.amountPaise) || args.amountPaise <= 0 || !Number.isFinite(args.overtimeMultiplier) || args.overtimeMultiplier < 1 || args.overtimeMultiplier > 10) throw new Error("INVALID_HOURLY_RATE");
    const rate = await ctx.db.get(args.rateId);
    if (!rate || rate.organizationId !== user.organizationId || rate.employmentType !== "hourly" || !rate.employeeId) throw new Error("HOURLY_RATE_NOT_FOUND");
    const employee = await ctx.db.get(rate.employeeId);
    if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "hourly") throw new Error("ACTIVE_HOURLY_EMPLOYEE_REQUIRED");
    const duplicate = await ctx.db.query("wageRates").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).eq("effectiveFrom", args.effectiveFrom)).first();
    if (duplicate && duplicate._id !== rate._id) throw new Error("WAGE_RATE_EFFECTIVE_DATE_EXISTS");
    await ctx.db.patch(rate._id, { amountPaise: args.amountPaise, overtimeMultiplier: args.overtimeMultiplier, effectiveFrom: args.effectiveFrom });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "hourly_wage_rate.updated", entityType: "wageRate", entityId: rate._id, metadata: { employeeCode: employee.employeeCode, previousAmountPaise: rate.amountPaise, amountPaise: args.amountPaise, previousOvertimeMultiplier: rate.overtimeMultiplier ?? null, overtimeMultiplier: args.overtimeMultiplier, previousEffectiveFrom: rate.effectiveFrom, effectiveFrom: args.effectiveFrom }, createdAt: Date.now() });
    return rate._id;
  },
});

export const submitHourlyReview = mutation({
  args: { employeeId: v.id("employees"), workDate: v.string(), regularMinutes: v.number(), overtimeMinutes: v.number(), reason: v.string() },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["supervisor"]);
    if (!validDate(args.workDate) || !Number.isSafeInteger(args.regularMinutes) || args.regularMinutes < 0 || args.overtimeMinutes !== 0 || !args.reason.trim() || args.reason.trim().length > 1000) throw new Error("INVALID_HOURLY_REVIEW");
    const employee = await ctx.db.get(args.employeeId);
    if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "hourly" || employee.status !== "active") throw new Error("ACTIVE_HOURLY_EMPLOYEE_REQUIRED");
    const org = await ctx.db.get(user.organizationId);
    if (!org) throw new Error("ORGANIZATION_NOT_FOUND");
    const assignments = await ctx.db.query("shiftAssignments")
      .withIndex("by_employee_date", q => q.eq("employeeId", employee._id).eq("workDate", args.workDate)).collect();
    if (assignments.length > 1) throw new Error("MULTIPLE_SHIFT_ASSIGNMENTS");
    const shiftId = assignments[0]?.shiftId ?? employee.defaultShiftId;
    const shift = shiftId ? await ctx.db.get(shiftId) : null;
    const validShift = shift && shift.organizationId === employee.organizationId && shift.isActive &&
      shift.startMinute >= 0 && shift.startMinute < 1440 && shift.endMinute >= 0 && shift.endMinute < 1440 &&
      shift.startMinute !== shift.endMinute;
    if (!validShift) throw new Error("VALID_SHIFT_REQUIRED_FOR_HOURLY_REVIEW");
    const { startAt: shiftStartAt, endAt: shiftEndAt } = getShiftWindow(dateStartUtc(args.workDate, ORCHID_TIME_ZONE), shift.startMinute, shift.endMinute);
    const eventWindowStart = dateStartUtc(args.workDate, ORCHID_TIME_ZONE);
    const events = await ctx.db.query("attendanceEvents").withIndex("by_employee_time", q => q.eq("employeeId", employee._id).gte("receivedAt", eventWindowStart).lt("receivedAt", shiftEndAt + 12 * 60 * 60000)).collect();
    if (!events.length || events.some(event => event.reviewStatus === "pending")) throw new Error("ATTENDANCE_MISSING_OR_PENDING_REVIEW");
    events.sort((a,b) => a.receivedAt - b.receivedAt);
    const buckets = calculateShiftWorkBuckets(events, shiftStartAt, shiftEndAt);
    const recordedBreakMinutes = buckets.breakMinutes;
    const recordedWorkMinutes = buckets.totalWorkMinutes - recordedBreakMinutes;
    if (args.regularMinutes > buckets.regularMinutes) throw new Error("REGULAR_HOURS_EXCEED_SCHEDULED_SHIFT");
    const maxEligibleRegularMinutes = buckets.regularMinutes;
    if (args.regularMinutes < maxEligibleRegularMinutes && args.reason.trim().length < 5) throw new Error("PAYABLE_HOURS_REDUCTION_REASON_REQUIRED");
    if (args.regularMinutes > recordedWorkMinutes) throw new Error("PAYABLE_HOURS_EXCEED_RECORDED_WORK");
    const applicableRate = await ctx.db.query("wageRates").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).lte("effectiveFrom", args.workDate)).order("desc").first();
    if (!applicableRate || applicableRate.organizationId !== user.organizationId || applicableRate.employmentType !== "hourly" || (applicableRate.effectiveTo && applicableRate.effectiveTo < args.workDate)) throw new Error("HOURLY_RATE_NOT_CONFIGURED");
    const prior = await ctx.db.query("hourlyWageReviews").withIndex("by_employee_date", q => q.eq("employeeId", employee._id).eq("workDate", args.workDate)).first();
    if (prior?.status === "approved") throw new Error("HOURLY_REVIEW_ALREADY_APPROVED");
    if (prior) throw new Error("HOURLY_REVIEW_ALREADY_SUBMITTED");
    const now = Date.now();
    const id = await ctx.db.insert("hourlyWageReviews", { organizationId: user.organizationId, employeeId: employee._id, workDate: args.workDate, recordedWorkMinutes, recordedBreakMinutes, maxEligibleRegularMinutes, suggestedRegularMinutes: args.regularMinutes, suggestedOvertimeMinutes: args.overtimeMinutes, supervisorReason: args.reason.trim(), status: "pending", submittedBy: user._id, submittedAt: now });
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: "hourly_wage_review.submitted", entityType: "hourlyWageReview", entityId: String(id), metadata: { employeeCode: employee.employeeCode, workDate: args.workDate, regularMinutes: args.regularMinutes, overtimeMinutes: args.overtimeMinutes }, createdAt: now });
    return id;
  },
});

export const decideHourlyReview = mutation({
  args: { reviewId: v.id("hourlyWageReviews"), decision: v.union(v.literal("approved"), v.literal("rejected")), note: v.optional(v.string()), approvedRegularMinutes: v.optional(v.number()), approvedOvertimeMinutes: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["superadmin", "admin"]);
    const review = await ctx.db.get(args.reviewId);
    if (!review || review.organizationId !== user.organizationId) throw new Error("HOURLY_REVIEW_NOT_FOUND");
    if (review.status !== "pending") throw new Error("HOURLY_REVIEW_ALREADY_DECIDED");
    if (args.decision === "approved") {
      const regular = args.approvedRegularMinutes ?? review.suggestedRegularMinutes;
      const overtime = args.approvedOvertimeMinutes ?? 0;
      if (!Number.isSafeInteger(regular) || regular < 0 || !Number.isSafeInteger(overtime) || overtime < 0) throw new Error("INVALID_APPROVED_HOURS");
      if (regular + overtime > review.recordedWorkMinutes) throw new Error("PAYABLE_HOURS_EXCEED_RECORDED_WORK");
      const maxEligible = review.maxEligibleRegularMinutes ?? review.suggestedRegularMinutes;
      if (regular > maxEligible) throw new Error("APPROVED_HOURS_EXCEED_ELIGIBLE_REGULAR_TIME");
      if (regular < maxEligible && (!args.note?.trim() || args.note.trim().length < 5)) throw new Error("ADMIN_EXCEPTION_APPROVAL_NOTE_REQUIRED");
      const employee = await ctx.db.get(review.employeeId);
      if (!employee || employee.organizationId !== user.organizationId || employee.employmentType !== "hourly") throw new Error("HOURLY_EMPLOYEE_NOT_FOUND");
      const rate = await ctx.db.query("wageRates").withIndex("by_employee_effective", q => q.eq("employeeId", employee._id).lte("effectiveFrom", review.workDate)).order("desc").first();
      if (!rate || rate.organizationId !== user.organizationId || rate.employmentType !== "hourly" || (rate.effectiveTo && rate.effectiveTo < review.workDate)) throw new Error("HOURLY_RATE_NOT_CONFIGURED");
      if (overtime > 0) throw new Error("OVERTIME_MUST_BE_APPROVED_IN_OVERTIME_MODULE");
      await ctx.db.patch(review._id, { status: "approved", approvedRegularMinutes: regular, approvedOvertimeMinutes: overtime, reviewerNote: args.note?.trim() || undefined, reviewedBy: user._id, reviewedAt: Date.now() });
    } else {
      if (!args.note?.trim()) throw new Error("REJECTION_REASON_REQUIRED");
      await ctx.db.patch(review._id, { status: "rejected", reviewerNote: args.note.trim(), reviewedBy: user._id, reviewedAt: Date.now() });
    }
    await ctx.db.insert("auditLogs", { organizationId: user.organizationId, actorUserId: user._id, action: args.decision === "approved" ? "hourly_wage_review.approved" : "hourly_wage_review.rejected", entityType: "hourlyWageReview", entityId: String(review._id), metadata: { maxEligibleRegularMinutes: review.maxEligibleRegularMinutes ?? null, suggestedRegularMinutes: review.suggestedRegularMinutes, approvedRegularMinutes: args.decision === "approved" ? (args.approvedRegularMinutes ?? review.suggestedRegularMinutes) : null, approvedOvertimeMinutes: args.approvedOvertimeMinutes ?? 0, supervisorReason: review.supervisorReason, note: args.note?.trim() || null }, createdAt: Date.now() });
    return { reviewed: true, decision: args.decision };
  },
});


export const wageRateAdminData=query({args:{},handler:async(ctx)=>{
 const user=await requireAdmin(ctx);const active=await ctx.db.query("employees").withIndex("by_org_status",q=>q.eq("organizationId",user.organizationId).eq("status","active")).collect();
 const load=async(list:typeof active,type:"hourly"|"daily")=>Promise.all(list.map(async employee=>{const [department,rates]=await Promise.all([ctx.db.get(employee.departmentId),ctx.db.query("wageRates").withIndex("by_employee_effective",q=>q.eq("employeeId",employee._id)).order("desc").collect()]);return {_id:employee._id,employeeCode:employee.employeeCode,name:[employee.firstName,employee.lastName].filter(Boolean).join(" "),departmentName:department?.name??"—",rates:rates.filter(r=>r.organizationId===user.organizationId&&r.employmentType===type).map(r=>({_id:r._id,amountPaise:r.amountPaise,effectiveFrom:r.effectiveFrom,effectiveTo:r.effectiveTo,overtimeMultiplier:r.overtimeMultiplier}))};}));
 return {hourlyEmployees:await load(active.filter(e=>e.employmentType==="hourly"),"hourly"),dailyEmployees:await load(active.filter(e=>e.employmentType==="daily"),"daily")};
}});
export const saveDailyRate=mutation({args:{employeeId:v.id("employees"),amountPaise:v.number(),effectiveFrom:v.string()},handler:async(ctx,args)=>{
 const user=await requireRole(ctx,["superadmin"]);if(!validDate(args.effectiveFrom)||!Number.isSafeInteger(args.amountPaise)||args.amountPaise<=0)throw new Error("INVALID_DAILY_RATE");
 const employee=await ctx.db.get(args.employeeId);if(!employee||employee.organizationId!==user.organizationId||employee.employmentType!=="daily"||employee.status!=="active")throw new Error("ACTIVE_DAILY_EMPLOYEE_REQUIRED");
 const prior=await ctx.db.query("wageRates").withIndex("by_employee_effective",q=>q.eq("employeeId",employee._id).eq("effectiveFrom",args.effectiveFrom)).first();if(prior)throw new Error("WAGE_RATE_EFFECTIVE_DATE_EXISTS");
 const now=Date.now();const id=await ctx.db.insert("wageRates",{organizationId:user.organizationId,employeeId:employee._id,employmentType:"daily",amountPaise:args.amountPaise,effectiveFrom:args.effectiveFrom,approvedBy:user._id,createdAt:now});
 await ctx.db.insert("auditLogs",{organizationId:user.organizationId,actorUserId:user._id,action:"daily_wage_rate.created",entityType:"wageRate",entityId:String(id),metadata:{employeeCode:employee.employeeCode,amountPaise:args.amountPaise,effectiveFrom:args.effectiveFrom},createdAt:now});return id;
}});
