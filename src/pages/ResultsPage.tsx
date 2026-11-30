import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSearch,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import type { AppPage } from "@/src/components/AppShell";
import { api } from "@/src/lib/api";
import { formatDateTime } from "@/src/lib/utils";
import type { VerificationJob } from "@/src/types/api";

interface ResultsPageProps {
  selectedJobId: number | null;
  onSelectJob: (jobId: number) => void;
  onNavigate: (page: AppPage) => void;
}

export function ResultsPage({ selectedJobId, onSelectJob, onNavigate }: ResultsPageProps) {
  const [jobs, setJobs] = useState<VerificationJob[]>([]);
  const [activeJob, setActiveJob] = useState<VerificationJob | null>(null);
  const [reviewStatus, setReviewStatus] = useState<
    "pending_review" | "approved" | "rejected" | "escalated"
  >("pending_review");
  const [reviewNotes, setReviewNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const list = await api.listVerificationJobs();
      setJobs(list);
      const chosen =
        (selectedJobId ? list.find((j) => j.id === selectedJobId) : null) || list[0] || null;
      setActiveJob(chosen);
      if (chosen) {
        onSelectJob(chosen.id);
        setReviewStatus(chosen.review_status);
        setReviewNotes(chosen.review_notes || "");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load verification results");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs();
  }, [selectedJobId]);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob) return;
    setSavingReview(true);
    try {
      const updated = await api.updateReview(activeJob.id, {
        review_status: reviewStatus,
        review_notes: reviewNotes,
      });
      setActiveJob(updated);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      toast.success("Human review status updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save review");
    } finally {
      setSavingReview(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeJob?.report_id) return;
    try {
      await api.downloadReport(
        activeJob.report_id,
        `verififlow_report_job_${activeJob.id}.pdf`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF download failed");
    }
  };

  if (loading) {
    return <Card className="p-8 h-64 animate-pulse bg-white" />;
  }

  if (!activeJob) {
    return (
      <Card className="p-10 text-center space-y-4">
        <p className="text-base font-medium text-foreground">No verification runs found</p>
        <p className="text-sm text-muted-foreground">
          Run a cross-document comparison or launch the synthetic demo from the dashboard.
        </p>
        <Button onClick={() => onNavigate("compare")}>Go to Document Comparison</Button>
      </Card>
    );
  }

  const stages = activeJob.stage_outputs;
  const variance = stages?.stage_2_consistency?.amount_variance;

  return (
    <div className="space-y-6">
      {/* Job Selector & Export Header */}
      <Card className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span
                className={
                  activeJob.overall_verdict === "PASS"
                    ? "inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#16a34a]"
                    : "inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#dc2626]"
                }
              >
                {activeJob.overall_verdict === "PASS" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                VERDICT: {activeJob.overall_verdict}
              </span>
              <span className="text-xs text-muted-foreground">
                Risk: {activeJob.risk_level.toUpperCase()} · Review: {activeJob.review_status.replace("_", " ")}
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-foreground">{activeJob.title}</h2>
            <p className="text-sm text-muted-foreground">{activeJob.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <select
              aria-label="Select verification job"
              value={activeJob.id}
              onChange={(e) => onSelectJob(Number(e.target.value))}
              className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground max-w-[260px]"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  #{j.id} — {j.title}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={() => onNavigate("evidence")}>
              <FileSearch className="h-4 w-4" />
              <span>Evidence Traceability</span>
            </Button>
            {activeJob.report_id && (
              <Button onClick={() => void handleDownloadPdf()}>
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Highlighted Amount Variance if present */}
      {variance && (
        <Card className="p-6 bg-[#fff8f8] border-red-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#dc2626] flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Deterministic Amount Discrepancy Detected
              </p>
              <p className="text-sm text-foreground">
                Billed amount exceeds baseline approved amount. Immediate manual review recommended prior to payment.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-6 shrink-0">
              <div>
                <p className="text-xs text-muted-foreground">Expected (PO)</p>
                <p className="font-mono text-base font-semibold text-foreground tabular-nums">
                  {variance.expected}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Actual (Invoice)</p>
                <p className="font-mono text-base font-semibold text-[#dc2626] tabular-nums">
                  {variance.actual}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Variance</p>
                <p className="font-mono text-base font-semibold text-[#dc2626] tabular-nums">
                  {variance.difference} ({variance.percent_diff})
                </p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* 4 Independent Pipeline Stages */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-semibold text-[#1d4ed8]">01. Document Understanding</p>
          <p className="font-mono text-2xl font-semibold mt-2 tabular-nums">
            {stages?.stage_1_understanding?.fields_extracted ?? 0} fields
          </p>
          <p className="text-xs text-muted-foreground mt-1.5">
            Across {stages?.stage_1_understanding?.documents_analyzed ?? 0} document(s). Missing field checks:{" "}
            {stages?.stage_1_understanding?.missing_fields?.length ?? 0} alert(s).
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-[#1d4ed8]">02. Consistency Validation</p>
          <p className="font-mono text-2xl font-semibold mt-2 tabular-nums">
            {stages?.stage_2_consistency?.discrepancies_found ?? 0} issue(s)
          </p>
          <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
            {stages?.stage_2_consistency?.deterministic_checks_run ?? 0} deterministic rule checks executed.
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-[#6d28d9]">03. Anomaly Analysis</p>
          <p className="font-mono text-sm font-semibold mt-2 text-foreground">
            {stages?.stage_3_anomaly_analysis?.adaption_inference_executed
              ? `Adaption (${stages.stage_3_anomaly_analysis.adaption_model})`
              : "Deterministic Synthesis"}
          </p>
          <p className="text-xs text-muted-foreground mt-1.5 line-clamp-3">
            {stages?.stage_3_anomaly_analysis?.adaption_error ||
              stages?.stage_3_anomaly_analysis?.analysis_summary}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-[#1d4ed8]">04. Report Generation</p>
          <p className="font-mono text-2xl font-semibold mt-2">
            {stages?.stage_4_report_generation?.verdict || activeJob.overall_verdict}
          </p>
          <p className="text-xs text-muted-foreground mt-1.5">
            {activeJob.report_id ? `PDF Report #${activeJob.report_id} ready` : "Report generated"}
          </p>
        </Card>
      </div>

      {/* Findings & Human Review Workflow */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Findings & Discrepancy Explanations</CardTitle>
            <CardDescription>
              Each finding explicitly records whether it originated from deterministic validation rules or Adaption AI inference
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeJob.findings.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                No discrepancies or anomalies were detected in this verification run.
              </p>
            ) : (
              activeJob.findings.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-border p-4 space-y-2 bg-[#faf9f6]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-foreground">{f.title}</h4>
                    <span className="font-mono text-xs text-muted-foreground">
                      {f.severity.toUpperCase()} · {f.source_origin === "adaption_ai" ? "Adaption AI" : "Deterministic Rule"}
                    </span>
                  </div>
                  <p className="text-sm text-foreground">{f.description}</p>
                  {f.explanation && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Explanation:</span> {f.explanation}
                    </p>
                  )}
                  {f.recommendation && (
                    <p className="text-xs text-[#1d4ed8]">
                      <span className="font-medium">Suggested Action:</span> {f.recommendation}
                    </p>
                  )}
                  <div className="pt-2 border-t border-border flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-muted-foreground">
                    <span>Source: {f.document_name || "Cross-Document"} · Page {f.page_number}</span>
                    {f.expected_value && <span>Expected: {f.expected_value}</span>}
                    {f.actual_value && <span>Actual: {f.actual_value}</span>}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Human Review Sign-Off</CardTitle>
            <CardDescription>
              Record auditor disposition and compliance notes
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveReview} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="review-status">Review Disposition</Label>
                <select
                  id="review-status"
                  value={reviewStatus}
                  onChange={(e) =>
                    setReviewStatus(
                      e.target.value as "pending_review" | "approved" | "rejected" | "escalated"
                    )
                  }
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm text-foreground"
                >
                  <option value="pending_review">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="escalated">Escalated for Audit</option>
                  <option value="rejected">Rejected / Hold Payment</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="review-notes">Reviewer Notes</Label>
                <Textarea
                  id="review-notes"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Document variance explanation, credit note request, or approval rationale..."
                />
              </div>

              <Button type="submit" className="w-full" disabled={savingReview}>
                {savingReview ? "Saving..." : "Update Review Decision"}
              </Button>

              {activeJob.reviewed_at && (
                <p className="text-xs text-muted-foreground pt-2 border-t border-border">
                  Last reviewed by {activeJob.reviewed_by} on {formatDateTime(activeJob.reviewed_at)}
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
