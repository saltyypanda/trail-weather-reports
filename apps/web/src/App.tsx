import { Link, Navigate, Route, Routes } from "react-router-dom";
import { ReportStatusPage } from "./pages/ReportStatusPage";
import { SubmitReportPage } from "./pages/SubmitReportPage";

export function App() {
  return (
    <>
      <header className="site-header">
        <Link to="/submit">Trail Weather Reports</Link>
      </header>
      <main>
        <Routes>
          <Route path="/submit" element={<SubmitReportPage />} />
          <Route path="/reports/:id" element={<ReportStatusPage />} />
          <Route path="*" element={<Navigate to="/submit" replace />} />
        </Routes>
      </main>
    </>
  );
}
