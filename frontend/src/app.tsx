import "@/styles/app.css";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/app-shell";

const LedgerPage = lazy(() =>
  import("@/features/ledger/ledger-page").then((module) => ({
    default: module.LedgerPage,
  })),
);
const RecordPage = lazy(() =>
  import("@/features/record/record-page").then((module) => ({
    default: module.RecordPage,
  })),
);
const PendingPage = lazy(() =>
  import("@/features/pending/pending-page").then((module) => ({
    default: module.PendingPage,
  })),
);
const DietPage = lazy(() =>
  import("@/features/diet/diet-page").then((module) => ({ default: module.DietPage })),
);
const JobsPage = lazy(() =>
  import("@/features/jobs/jobs-page").then((module) => ({ default: module.JobsPage })),
);
const AnalysisPage = lazy(() =>
  import("@/features/analysis/analysis-page").then((module) => ({
    default: module.AnalysisPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/features/settings/settings-page").then((module) => ({ default: module.SettingsPage })),
);

export function App() {
  return (
    <AppShell>
      <Suspense fallback={<p className="muted-text">正在载入页面…</p>}>
        <Routes>
          <Route path="/record" element={<RecordPage />} />
          <Route path="/pending" element={<PendingPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/plans" element={<Navigate to="/record" replace />} />
          <Route path="/diet" element={<DietPage />} />
          <Route path="/jobs/:view?" element={<JobsPage />} />
          <Route path="/analysis" element={<AnalysisPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/record" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}
