import React, { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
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
import type { VerificationJob } from "@/src/types/api";

interface HistoryPageProps {
  onSelectJob: (jobId: number) => void;
  onNavigate: (page: AppPage) => void;
}

export function HistoryPage({ onSelectJob, onNavigate }: HistoryPageProps) {
  const [jobs, setJobs] = useState<VerificationJob[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "DISCREPANCY" | "PASS" | "PENDING_REVIEW">("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const list = await api.listVerificationJobs();
        setJobs(list);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load verification history");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const filtered = jobs.filter((j) => {
    if (filter === "DISCREPANCY" && j.overall_verdict === "PASS") return false;
    if (filter === "PASS" && j.overall_verdict !== "PASS") return false;
    if (filter === "PENDING_REVIEW" && j.review_status !== "pending_review") return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        j.title.toLowerCase().includes(q) ||
        j.summary.toLowerCase().includes(q) ||
        j.overall_verdict.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle>Verification Audit History</CardTitle>
            <CardDescription>
              Search and filter every single-document and cross-document verification job
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jobs..."
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-secondary rounded-lg">
              {(["ALL", "DISCREPANCY", "PASS", "PENDING_REVIEW"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    filter === tab ? "bg-white text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  {tab === "ALL"
                    ? "All"
                    : tab === "DISCREPANCY"
                    ? "Flagged"
                    : tab === "PASS"
                    ? "Passed"
                    : "Pending Review"}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-sm text-muted-foreground">Loading history...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No matching verification jobs found.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Verdict</TableHead>
                  <TableHead>Findings</TableHead>
                  <TableHead>Review Status</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                  <TableHead className="text-right">Report</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((job) => (
                  <TableRow
                    key={job.id}
                    className="cursor-pointer"
                    onClick={() => {
                      onSelectJob(job.id);
                      onNavigate("results");
                    }}
                  >
                    <TableCell className="font-mono text-xs tabular-nums">#{job.id}</TableCell>
                    <TableCell className="font-medium text-foreground max-w-xs truncate">
                      {job.title}
                    </TableCell>
                    <TableCell
                      className={`font-mono text-xs font-semibold ${
                        job.overall_verdict === "PASS" ? "text-[#16a34a]" : "text-[#dc2626]"
                      }`}
                    >
                      {job.overall_verdict}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {job.findings.length}
                    </TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {job.review_status.replace("_", " ")}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(job.created_at)}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      {job.report_id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void api.downloadReport(
                              job.report_id!,
                              `verififlow_report_job_${job.id}.pdf`
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      )}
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
