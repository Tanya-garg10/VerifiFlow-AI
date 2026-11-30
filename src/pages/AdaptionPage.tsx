import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  Play,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { api } from "@/src/lib/api";
import { formatDateTime } from "@/src/lib/utils";
import type { AdaptionDatasetJob, AdaptionOverview } from "@/src/types/api";

export function AdaptionPage() {
  const [overview, setOverview] = useState<AdaptionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [maxRows, setMaxRows] = useState(20);

  const loadOverview = async (syncRowsDefault = false) => {
    setLoading(true);
    try {
      const data = await api.getAdaptionOverview();
      setOverview(data);
      if (syncRowsDefault && data.training_csv_rows > 0) {
        setMaxRows(data.training_csv_rows);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load Adaption overview");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview(true);
  }, []);

  const handleRunOptimization = async () => {
    setRunning(true);
    const boundedRows =
      overview && overview.training_csv_rows > 0
        ? Math.min(maxRows, overview.training_csv_rows)
        : maxRows;
    try {
      const job: AdaptionDatasetJob = await api.optimizeAdaption({
        max_rows: boundedRows,
        wait_for_completion: true,
      });
      if (job.processing_status === "succeeded") {
        toast.success("Adaption Adaptive Data pipeline completed successfully");
      } else {
        toast.error(job.error_message || `Adaption run status: ${job.processing_status}`);
      }
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Adaption optimization failed");
    } finally {
      setRunning(false);
    }
  };

  const handleSyncStatus = async (datasetId: string) => {
    setSyncingId(datasetId);
    try {
      const updated = await api.getAdaptionStatus(datasetId);
      toast.success(`Synced dataset ${datasetId}: ${updated.processing_status}`);
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to query Adaption dataset status");
    } finally {
      setSyncingId(null);
    }
  };

  if (loading || !overview) {
    return <Card className="p-8 h-72 animate-pulse bg-white" />;
  }

  const latest = overview.latest_job;
  const evalSummary = latest?.evaluation_summary?.summary as
    | {
        grade_before?: string;
        grade_after?: string;
        score_before?: number;
        score_after?: number;
        improvement_percent?: number;
      }
    | undefined;

  return (
    <div className="space-y-6">
      {/* Status Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Adaption Connection</p>
          <div className="flex items-center gap-2 mt-2">
            {overview.api_key_configured ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-[#16a34a]" />
                <span className="font-display text-lg font-semibold text-[#16a34a]">Connected</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-5 w-5 text-[#d97706]" />
                <span className="font-display text-lg font-semibold text-[#d97706]">Key Not Set</span>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-2 font-mono">
            adaption SDK v{overview.sdk_version || "0.20.0"}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Active Dataset ID</p>
          <p className="font-mono text-sm font-semibold text-foreground mt-2.5 truncate">
            {latest?.dataset_id || "None uploaded yet"}
          </p>
          <p className="text-xs text-muted-foreground mt-2.5">
            Ingestion: {latest ? latest.ingestion_status : "not_started"}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Adaptive Data Processing</p>
          <p
            className={`font-mono text-lg font-semibold mt-2 ${
              latest?.processing_status === "succeeded"
                ? "text-[#16a34a]"
                : latest?.processing_status === "failed" || latest?.processing_status === "timeout"
                ? "text-[#dc2626]"
                : "text-foreground"
            }`}
          >
            {latest ? latest.processing_status.toUpperCase() : "NOT STARTED"}
          </p>
          <p className="text-xs text-muted-foreground mt-2 tabular-nums">
            CSV source: {overview.training_csv_rows} synthetic rows
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-muted-foreground">Last Successful Operation</p>
          <p className="font-mono text-sm font-semibold text-foreground mt-2.5">
            {overview.last_successful_operation
              ? formatDateTime(overview.last_successful_operation)
              : "No completed run yet"}
          </p>
          <p className="text-xs text-muted-foreground mt-2.5">
            Model: {overview.inference_model}
          </p>
        </Card>
      </div>

      {/* Control Card + Evaluation Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-[#6d28d9]" />
              <span>Run Adaptive Data Optimization</span>
            </CardTitle>
            <CardDescription>
              Uploads verification_training_data.csv (instruction & response columns), polls ingestion, launches Adaptive Data, and retrieves evaluation results from Adaption.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!overview.api_key_configured && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <p className="font-semibold">ADAPTION_API_KEY is not configured in the backend environment.</p>
                <p className="mt-1">
                  Set ADAPTION_API_KEY in your server environment or Secrets panel to run live Adaption uploads and Adaptive Data jobs. VerifiFlow never fabricates API responses when credentials are missing.
                </p>
              </div>
            )}

            <div className="rounded-lg bg-[#faf9f6] border border-border p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Training CSV</span>
                <span className="font-mono text-foreground">verification_training_data.csv</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Column Mapping</span>
                <span className="font-mono text-foreground">prompt→instruction, completion→response</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Training Type</span>
                <span className="font-mono text-foreground">instruction_dataset</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-rows">Max Rows Specification</Label>
              <Input
                id="max-rows"
                type="number"
                min={1}
                max={5000}
                value={maxRows}
                onChange={(e) => setMaxRows(Number(e.target.value) || 100)}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                variant="violet"
                className="flex-1"
                onClick={() => void handleRunOptimization()}
                disabled={running}
              >
                <Play className="h-4 w-4" />
                <span>{running ? "Running Adaption Pipeline..." : "Upload & Run Adaptive Data"}</span>
              </Button>
              {latest?.dataset_id && (
                <Button
                  variant="outline"
                  onClick={() => void handleSyncStatus(latest.dataset_id!)}
                  disabled={syncingId === latest.dataset_id}
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Poll Status</span>
                </Button>
              )}
            </div>

            {latest?.error_message && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-[#dc2626]">
                <p className="font-semibold">Latest Error Detail</p>
                <p className="mt-1 break-words font-mono">{latest.error_message}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Adaption Evaluation Metrics</CardTitle>
            <CardDescription>
              Displays only verified evaluation metrics returned directly by client.datasets.get() and get_evaluation()
            </CardDescription>
          </CardHeader>
          <CardContent>
            {latest?.processing_status !== "succeeded" || !latest?.evaluation_summary ? (
              <div className="border border-dashed border-border rounded-lg p-8 text-center space-y-2">
                <p className="text-sm font-medium text-foreground">
                  No completed Adaption evaluation metrics available yet
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Evaluation grades and scores are populated exclusively after a live Adaption Adaptive Data job confirms status &ldquo;succeeded&rdquo;.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {evalSummary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-lg bg-[#faf9f6] border border-border">
                      <p className="text-xs text-muted-foreground">Grade Before</p>
                      <p className="font-mono text-2xl font-semibold mt-1">
                        {evalSummary.grade_before || "—"}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#faf9f6] border border-border">
                      <p className="text-xs text-muted-foreground">Grade After</p>
                      <p className="font-mono text-2xl font-semibold text-[#16a34a] mt-1">
                        {evalSummary.grade_after || "—"}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#faf9f6] border border-border">
                      <p className="text-xs text-muted-foreground">Score Delta</p>
                      <p className="font-mono text-lg font-semibold mt-1 tabular-nums">
                        {evalSummary.score_before ?? "—"} → {evalSummary.score_after ?? "—"}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-[#faf9f6] border border-border">
                      <p className="text-xs text-muted-foreground">Improvement</p>
                      <p className="font-mono text-2xl font-semibold text-[#6d28d9] mt-1 tabular-nums">
                        {evalSummary.improvement_percent !== undefined
                          ? `+${evalSummary.improvement_percent}%`
                          : "—"}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-2">
                    Raw Adaption Evaluation Payload
                  </p>
                  <pre className="text-xs font-mono bg-[#faf9f6] border border-border rounded-lg p-3.5 max-h-52 overflow-y-auto">
                    {JSON.stringify(latest.evaluation_summary, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Processing History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Adaptive Data Processing History</CardTitle>
          <CardDescription>Audit log of all Adaption dataset upload and optimization runs</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {overview.history.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No Adaptive Data jobs have been launched yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset ID</TableHead>
                  <TableHead>Ingestion</TableHead>
                  <TableHead>Processing</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead>Error / Evaluation</TableHead>
                  <TableHead className="text-right">Timestamp</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-xs text-foreground">
                      {item.dataset_id || "—"}
                    </TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {item.ingestion_status}
                    </TableCell>
                    <TableCell
                      className={`font-mono text-xs font-semibold ${
                        item.processing_status === "succeeded"
                          ? "text-[#16a34a]"
                          : item.processing_status === "failed" || item.processing_status === "timeout"
                          ? "text-[#dc2626]"
                          : "text-foreground"
                      }`}
                    >
                      {item.processing_status}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {item.row_count ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {item.error_message ||
                        (item.evaluation_summary ? "Evaluation retrieved" : "—")}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(item.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      {item.dataset_id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleSyncStatus(item.dataset_id!)}
                          disabled={syncingId === item.dataset_id}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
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
