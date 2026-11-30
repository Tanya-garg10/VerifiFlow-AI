/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Toaster, toast } from "sonner";
import { AppShell, type AppPage } from "@/src/components/AppShell";
import { AuthProvider, useAuth } from "@/src/contexts/AuthContext";
import { api } from "@/src/lib/api";
import { AdaptionPage } from "@/src/pages/AdaptionPage";
import { AuthPage } from "@/src/pages/AuthPage";
import { ComparisonPage } from "@/src/pages/ComparisonPage";
import { DashboardPage } from "@/src/pages/DashboardPage";
import { EvidencePage } from "@/src/pages/EvidencePage";
import { HistoryPage } from "@/src/pages/HistoryPage";
import { LandingPage } from "@/src/pages/LandingPage";
import { ReportsSettingsPage } from "@/src/pages/ReportsSettingsPage";
import { ResultsPage } from "@/src/pages/ResultsPage";
import { UploadWorkspacePage } from "@/src/pages/UploadWorkspacePage";

function VerifiFlowRouter() {
  const { user, loginDemo, logout } = useAuth();
  const [page, setPage] = useState<AppPage>("landing");
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [demoRunning, setDemoRunning] = useState(false);

  const handleLandingTryDemo = async () => {
    setDemoRunning(true);
    try {
      await loginDemo();
      const jobs = await api.listVerificationJobs();
      if (jobs.length > 0) {
        setSelectedJobId(jobs[0].id);
      }
      setPage("results");
      toast.success("Loaded synthetic Rs. 45,000 vs Rs. 40,000 verification demo");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to launch demo");
      setPage("auth");
    } finally {
      setDemoRunning(false);
    }
  };

  const handleWorkspaceRunDemo = async () => {
    setDemoRunning(true);
    try {
      const res = await api.loadDemoDocuments();
      setSelectedJobId(res.job.id);
      setPage("results");
      toast.success(`Synthetic demo verified: ${res.job.overall_verdict}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Demo run failed");
    } finally {
      setDemoRunning(false);
    }
  };

  if (!user) {
    if (page === "auth") {
      return (
        <AuthPage
          onBack={() => setPage("landing")}
          onSuccess={() => setPage("dashboard")}
        />
      );
    }
    return (
      <LandingPage
        onGetStarted={() => setPage("auth")}
        onTryDemo={() => void handleLandingTryDemo()}
      />
    );
  }

  const activeWorkspacePage: AppPage =
    page === "landing" || page === "auth" ? "dashboard" : page;

  return (
    <AppShell
      currentPage={activeWorkspacePage}
      onNavigate={setPage}
      user={user}
      onLogout={() => {
        logout();
        setSelectedJobId(null);
        setPage("landing");
      }}
      onRunDemo={() => void handleWorkspaceRunDemo()}
      demoRunning={demoRunning}
    >
      {activeWorkspacePage === "dashboard" && (
        <DashboardPage
          onNavigate={setPage}
          onSelectJob={(id) => setSelectedJobId(id)}
          onRunDemo={handleWorkspaceRunDemo}
          demoRunning={demoRunning}
        />
      )}
      {activeWorkspacePage === "upload" && (
        <UploadWorkspacePage onNavigate={setPage} />
      )}
      {activeWorkspacePage === "compare" && (
        <ComparisonPage
          onNavigate={setPage}
          onJobCreated={(id) => setSelectedJobId(id)}
        />
      )}
      {activeWorkspacePage === "results" && (
        <ResultsPage
          selectedJobId={selectedJobId}
          onSelectJob={(id) => setSelectedJobId(id)}
          onNavigate={setPage}
        />
      )}
      {activeWorkspacePage === "evidence" && (
        <EvidencePage selectedJobId={selectedJobId} />
      )}
      {activeWorkspacePage === "adaption" && <AdaptionPage />}
      {activeWorkspacePage === "history" && (
        <HistoryPage
          onSelectJob={(id) => setSelectedJobId(id)}
          onNavigate={setPage}
        />
      )}
      {activeWorkspacePage === "reports" && <ReportsSettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <VerifiFlowRouter />
      <Toaster position="top-right" richColors />
    </AuthProvider>
  );
}
