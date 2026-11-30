import React from "react";
import {
  Activity,
  BrainCircuit,
  Clock,
  FileCheck2,
  FileSearch,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { User } from "@/src/types/api";

export type AppPage =
  | "landing"
  | "auth"
  | "dashboard"
  | "upload"
  | "compare"
  | "results"
  | "evidence"
  | "adaption"
  | "history"
  | "reports";

interface AppShellProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: User;
  onLogout: () => void;
  onRunDemo?: () => void;
  demoRunning?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "dashboard", label: "Analytics Dashboard", icon: LayoutDashboard },
  { id: "upload", label: "Document Workspace", icon: UploadCloud },
  { id: "compare", label: "Document Comparison", icon: GitCompare },
  { id: "results", label: "AI Verification Results", icon: FileCheck2 },
  { id: "evidence", label: "Evidence Traceability", icon: FileSearch },
  { id: "adaption", label: "Adaption Intelligence", icon: BrainCircuit },
  { id: "history", label: "Verification History", icon: Clock },
  { id: "reports", label: "PDF Reports & Settings", icon: Settings },
];

const PAGE_TITLES: Record<AppPage, string> = {
  landing: "Overview",
  auth: "Sign In",
  dashboard: "Analytics Dashboard",
  upload: "Document Upload Workspace",
  compare: "Cross-Document Comparison",
  results: "AI Verification Results",
  evidence: "Evidence Traceability",
  adaption: "Adaption Intelligence",
  history: "Verification History",
  reports: "PDF Reports & Settings",
};

export function AppShell({
  currentPage,
  onNavigate,
  user,
  onLogout,
  onRunDemo,
  demoRunning,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-white">
        <div className="h-16 px-6 flex items-center border-b border-border">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md cursor-pointer"
          >
            <div className="h-8 w-8 rounded-lg bg-[#1d4ed8] flex items-center justify-center text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-foreground whitespace-nowrap">
              VerifiFlow AI
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary Sidebar">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-[#eef2ff] text-[#1d4ed8]"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active ? "text-[#1d4ed8]" : "text-muted-foreground")} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border">
          <div className="flex items-center gap-3 mb-3">
            <img
              src="/src/assets/images/avatar_compliance_lead_1796051535471.jpg"
              alt={user.full_name}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover border border-border bg-secondary shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground truncate">{user.full_name}</p>
              <p className="text-xs text-muted-foreground truncate">
                {user.role.charAt(0).toUpperCase() + user.role.slice(1)} · {user.email}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            onClick={onLogout}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white border-r border-border flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-border">
              <span className="font-display text-base font-bold">VerifiFlow AI</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-md hover:bg-secondary cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-[#eef2ff] text-[#1d4ed8]"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-border">
              <Button variant="outline" size="sm" className="w-full" onClick={onLogout}>
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        <header className="h-16 bg-white/95 backdrop-blur-xs border-b border-border px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-border hover:bg-secondary cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-muted-foreground hidden sm:inline">Workspace</span>
              <span className="text-muted-foreground hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-foreground truncate">
                {PAGE_TITLES[currentPage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onRunDemo && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRunDemo}
                disabled={demoRunning}
                className="hidden sm:inline-flex"
              >
                <Activity className="h-3.5 w-3.5 text-[#6d28d9]" />
                <span>{demoRunning ? "Running Demo..." : "Run Synthetic Demo"}</span>
              </Button>
            )}
            <Button size="sm" onClick={() => onNavigate("upload")}>
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Upload Document</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
