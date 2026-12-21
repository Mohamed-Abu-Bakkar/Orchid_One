"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { Clock3, Zap } from "lucide-react";
import { HourlyWorkforce } from "@/components/admin/hourly-workforce";
import { OvertimeManagement } from "@/components/admin/overtime-management";

type WorkforceTab = "hourly" | "overtime";

export function WorkforceOperations() {
  const [tab, setTab] = useState<WorkforceTab>("hourly");
  const pendingCount = useQuery(api.overtime.pendingManagementCount, {});

  return (
    <section className="sec">
      <div className="page-head">
        <div>
          <h2 className="t-h1" style={{ fontSize: 22 }}>Workforce Operations</h2>
          <p className="sub">Review hourly attendance, payable earnings and overtime decisions.</p>
        </div>
      </div>
      <div className="workforce-tabs" role="tablist" aria-label="Workforce operations">
        <button type="button" role="tab" aria-selected={tab === "hourly"} className={"workforce-tab" + (tab === "hourly" ? " active" : "")} onClick={() => setTab("hourly")}>
          <Clock3 size={17} /> Hourly Workforce
        </button>
        <button type="button" role="tab" aria-selected={tab === "overtime"} className={"workforce-tab" + (tab === "overtime" ? " active" : "")} onClick={() => setTab("overtime")}>
          <Zap size={17} /> Overtime
          {pendingCount !== undefined && pendingCount > 0 && <span className="workforce-tab-count">{pendingCount > 99 ? "99+" : pendingCount}</span>}
        </button>
      </div>
      <div role="tabpanel" className="workforce-tab-panel">
        {tab === "hourly" ? <HourlyWorkforce /> : <OvertimeManagement />}
      </div>
    </section>
  );
}
