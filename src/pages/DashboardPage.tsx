import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  FileText,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import type { AppPage } from "@/src/components/AppShell";
import { api } from "@/src/lib/api";
import { formatDateTime } from "@/src/lib/utils";
import type { DashboardStats } from "@/src/types/api";

interface DashboardPageProps {
  onNavigate: (page: AppPage) => void;
  onSelectJob: (jobId: number) => void;
  onRunDemo: () => Promise<void>;
  demoRunning: boolean;
}

export function DashboardPage({
  onNavigate,
  onSelectJob,
  onRunDemo,
  demoRunning,
}: DashboardPageProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard statistics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-6 h-28 animate-pulse bg-white" />
          ))}
        </div>
        <Card className="h-80 animate-pulse bg-white" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <Card className="p-8 text-center space-y-4">
        <p className="text-sm text-[#dc2626]">{error || "Unable to load analytics."}</p>
        <Button variant="outline" onClick={() => void loadStats()}>
          <RefreshCw className="h-4 w-4" />
          <span>Retry</span>
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Documents Indexed</p>
          <p className="font-mono text-3xl font-semibold text-foreground mt-2 tabular-nums">
            {stats.total_documents}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            PDF · PNG · JPG · DOCX
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Verification Runs</p>
          <p className="font-mono text-3xl font-semibold text-foreground mt-2 tabular-nums">
            {stats.total_verifications}
          </p>
          <p className="text-xs text-muted-foreground mt-2 tabular-nums">
            Pass rate: {stats.pass_rate_percent}%
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Discrepancies Flagged</p>
          <p className="font-mono text-3xl font-semibold text-[#dc2626] mt-2 tabular-nums">
            {stats.discrepancies_detected}
          </p>
          <p className="text-xs text-muted-foreground mt-2 tabular-nums">
            {stats.pending_reviews} pending human sign-off
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Adaption AI Status</p>
          <p className="font-mono text-xl font-semibold text-[#6d28d9] mt-2.5 truncate">
            {stats.adaption_connected ? "API Key Configured" : "Awaiting API Key"}
          </p>
          <p className="text-xs text-muted-foreground mt-2.5">
            Dataset job: {stats.adaption_dataset_status.replace("_", " ")}
          </p>
        </Card>
      </div>

      {/* Synthetic Demo Quick Action + Analytics Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Findings by Category</CardTitle>
              <CardDescription>
                Deterministic discrepancies and missing fields across verification runs
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => void loadStats()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>
          </CardHeader>
          <CardContent>
            {stats.findings_by_category.length === 0 ? (
              <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-border rounded-lg p-6">
                <FileText className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">No findings recorded yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload documents or run the synthetic demo to generate verification analytics.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.findings_by_category} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e3dc" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 12, fill: "#62626b" }}
                      axisLine={{ stroke: "#e5e3dc" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#62626b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#e5e3dc",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" fill="#1d4ed8" radius={[6, 6, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader>
            <CardTitle>Synthetic Discrepancy Demo</CardTitle>
            <CardDescription>
              Test real PyMuPDF extraction and cross-document verification on synthetic procurement PDFs
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-[#faf9f6] border border-border p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sample Purchase Order</span>
                <span className="font-mono font-medium tabular-nums">Rs. 40,000.00</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sample Invoice</span>
                <span className="font-mono font-semibold text-[#dc2626] tabular-nums">Rs. 45,000.00</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-border">
                <span className="text-muted-foreground">Deliberate Variance</span>
                <span className="font-mono font-semibold text-[#dc2626] tabular-nums">+Rs. 5,000 (+12.50%)</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                className="flex-1"
                onClick={() => {
                  void onRunDemo().then(() => loadStats());
                }}
                disabled={demoRunning}
              >
                <Play className="h-4 w-4" />
                <span>{demoRunning ? "Running Pipeline..." : "Run Synthetic Demo"}</span>
              </Button>
              <Button variant="outline" onClick={() => onNavigate("adaption")}>
                <BrainCircuit className="h-4 w-4 text-[#6d28d9]" />
                <span>Adaption AI</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Verification Jobs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Recent Verification Runs</CardTitle>
            <CardDescription>Click any run to inspect stage outputs, evidence, and human review</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => onNavigate("history")}>
            <span>View All History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {stats.recent_jobs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No verification jobs yet. Upload documents or run the synthetic demo above.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Verification Job</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Verdict</TableHead>
                  <TableHead>Review Status</TableHead>
                  <TableHead className="text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.recent_jobs.map((job) => (
                  <TableRow
                    key={job.id}
                    className="cursor-pointer"
                    onClick={() => {
                      onSelectJob(job.id);
                      onNavigate("results");
                    }}
                  >
                    <TableCell className="font-medium text-foreground">
                      {job.title}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {job.mode === "cross_document" ? "Cross-Document" : "Single Document"}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          job.overall_verdict === "PASS"
                            ? "inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#16a34a]"
                            : "inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#dc2626]"
                        }
                      >
                        {job.overall_verdict === "PASS" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {job.overall_verdict}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground capitalize">
                      {job.review_status.replace("_", " ")}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(job.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
