import React, { useEffect, useState } from "react";
import { Download, FileCheck, Shield } from "lucide-react";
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
import { useAuth } from "@/src/contexts/AuthContext";
import { api } from "@/src/lib/api";
import { formatDateTime } from "@/src/lib/utils";
import type { AdaptionOverview, ReportItem } from "@/src/types/api";

export function ReportsSettingsPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [adaptionMeta, setAdaptionMeta] = useState<AdaptionOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [reps, meta] = await Promise.all([
          api.listReports(),
          api.getAdaptionOverview(),
        ]);
        setReports(reps);
        setAdaptionMeta(meta);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load reports");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-[#1d4ed8]" />
              <span>Generated PDF Audit Reports</span>
            </CardTitle>
            <CardDescription>
              Multi-section ReportLab verification reports stored securely per user account
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-8 text-sm text-muted-foreground">Loading reports...</div>
            ) : reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No PDF reports generated yet. Run a verification job to export a PDF report.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Verification Job</TableHead>
                    <TableHead>Verdict</TableHead>
                    <TableHead>PDF Filename</TableHead>
                    <TableHead className="text-right">Generated</TableHead>
                    <TableHead className="text-right">Download</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((rep) => (
                    <TableRow key={rep.id}>
                      <TableCell className="font-medium text-foreground max-w-[220px] truncate">
                        {rep.job_title}
                      </TableCell>
                      <TableCell
                        className={`font-mono text-xs font-semibold ${
                          rep.overall_verdict === "PASS" ? "text-[#16a34a]" : "text-[#dc2626]"
                        }`}
                      >
                        {rep.overall_verdict}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground max-w-[200px] truncate">
                        {rep.filename}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {formatDateTime(rep.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void api.downloadReport(rep.id, rep.filename)}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#6d28d9]" />
              <span>Workspace & Engine Settings</span>
            </CardTitle>
            <CardDescription>
              Runtime environment and security configuration
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-2 border-b border-border pb-4">
              <p className="text-xs font-semibold text-muted-foreground">Account Profile</p>
              <div className="flex justify-between">
                <span className="text-muted-foreground">User</span>
                <span className="font-medium text-foreground">{user?.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email</span>
                <span className="font-mono text-xs text-foreground">{user?.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Role</span>
                <span className="capitalize font-medium text-foreground">{user?.role}</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">Extraction & AI Runtime</p>
              <div className="flex justify-between">
                <span className="text-muted-foreground">PDF Engine</span>
                <span className="font-mono text-xs">PyMuPDF</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">OCR Engine</span>
                <span className="font-mono text-xs">Tesseract 5</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Adaption API Key</span>
                <span className="font-mono text-xs">
                  {adaptionMeta?.api_key_configured ? "Configured (Server Env)" : "Not Configured"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Inference Model</span>
                <span className="font-mono text-xs">{adaptionMeta?.inference_model || "—"}</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground pt-3 border-t border-border">
              Credentials such as ADAPTION_API_KEY remain strictly on the Python backend and are never transmitted to the browser.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
