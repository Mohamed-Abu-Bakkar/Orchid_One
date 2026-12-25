"use client";

import { HourlyWorkforce } from "@/components/admin/hourly-workforce";

export function WorkforceOperations() {
  return <section className="sec">
    <div className="page-head">
      <div>
        <h2 className="t-h1" style={{ fontSize: 22 }}>Workforce Operations</h2>
        <p className="sub">Review hourly attendance, payable earnings and overtime decisions together.</p>
      </div>
    </div>
    <HourlyWorkforce />
  </section>;
}
