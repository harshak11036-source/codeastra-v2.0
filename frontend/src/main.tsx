import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { HomePage } from "@/pages/HomePage";
import { AnalyzePage } from "@/pages/AnalyzePage";
import { BriefPage } from "@/pages/BriefPage";
import { ClientQuestionnairePage } from "@/pages/ClientQuestionnairePage";
import { SettingsPage } from "@/pages/SettingsPage";
import { Layout } from "@/components/Layout/Layout";
import "@/styles/globals.css";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/analyze" element={<AnalyzePage />} />
          <Route path="/brief/:projectId" element={<BriefPage />} />
          <Route path="/client/:projectId" element={<ClientQuestionnairePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);