import React, { useEffect, useState } from "react";
import { ArrowRight, CheckSquare, GitCompare, Play, Square } from "lucide-react";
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
import type { AppPage } from "@/src/components/AppShell";
import { api } from "@/src/lib/api";
import type { DocumentItem } from "@/src/types/api";

interface ComparisonPageProps {
  onNavigate: (page: AppPage) => void;
  onJobCreated: (jobId: number) => void;
}

export function ComparisonPage({ onNavigate, onJobCreated }: ComparisonPageProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [jobTitle, setJobTitle] = useState("Cross-Document Audit Check");
  const [mode, setMode] = useState<"cross_document" | "single_document">("cross_document");
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const list = await api.listDocuments();
        setDocuments(list);
        if (list.length >= 2) {
          setSelectedIds([list[0].id, list[1].id]);
          setMode("cross_document");
        } else if (list.length === 1) {
          setSelectedIds([list[0].id]);
          setMode("single_document");
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load documents");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedDocs = documents.filter((d) => selectedIds.includes(d.id));

  const fieldKeys = Array.from(
    new Set(selectedDocs.flatMap((d) => d.extracted_fields.map((f) => f.field_name)))
  );

  const handleRun = async () => {
    if (selectedIds.length === 0) {
      toast.error("Select at least one document.");
      return;
    }
    if (mode === "cross_document" && selectedIds.length < 2) {
      toast.error("Cross-document comparison requires at least 2 documents.");
      return;
    }
    setRunning(true);
    try {
      const job = await api.runVerification({
        title: jobTitle.trim() || "Document Verification Run",
        document_ids: selectedIds,
        mode,
      });
      toast.success(`Verification completed: ${job.overall_verdict}`);
      onJobCreated(job.id);
      onNavigate("results");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification run failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Document Selector */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Select Documents to Compare</CardTitle>
            <CardDescription>
              Choose two or more documents (e.g., Purchase Order + Invoice) or a single document for integrity checks
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="job-title">Verification Run Title</Label>
              <Input
                id="job-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Q1 Procurement Reconciliation"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Analysis Mode</Label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-secondary rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode("cross_document")}
                  className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mode === "cross_document" ? "bg-white text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  Cross-Document
                </button>
                <button
                  type="button"
                  onClick={() => setMode("single_document")}
                  className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mode === "single_document" ? "bg-white text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  Single Document
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {loading ? (
                <p className="text-sm text-muted-foreground py-4">Loading uploaded documents...</p>
              ) : documents.length === 0 ? (
                <div className="border border-dashed border-border rounded-lg p-6 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">No documents available yet.</p>
                  <Button size="sm" onClick={() => onNavigate("upload")}>
                    Upload Documents
                  </Button>
                </div>
              ) : (
                documents.map((doc) => {
                  const checked = selectedIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleSelect(doc.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${
                        checked
                          ? "border-[#1d4ed8] bg-[#eef2ff]/50"
                          : "border-border bg-white hover:bg-[#faf9f6]"
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-4 w-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate">{doc.filename}</p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {doc.doc_type.replace("_", " ")} · {doc.extracted_fields.length} extracted fields
                          {doc.is_synthetic ? " · Synthetic" : ""}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <Button className="w-full" onClick={() => void handleRun()} disabled={running || selectedIds.length === 0}>
              <Play className="h-4 w-4" />
              <span>{running ? "Executing 4-Stage Pipeline..." : "Run 4-Stage Verification"}</span>
            </Button>
          </CardContent>
        </Card>

        {/* Side-by-Side Field Matrix Preview */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Side-by-Side Extracted Field Matrix</CardTitle>
              <CardDescription>
                Pre-verification field alignment across selected documents
              </CardDescription>
            </div>
            <GitCompare className="h-4 w-4 text-[#1d4ed8]" />
          </CardHeader>
          <CardContent className="p-0">
            {selectedDocs.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                Select one or more documents on the left to preview extracted field alignment.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Field</TableHead>
                    {selectedDocs.map((d) => (
                      <TableHead key={d.id} className="max-w-[180px] truncate">
                        {d.filename}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fieldKeys.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={selectedDocs.length + 1} className="text-center text-muted-foreground py-8">
                        No structured fields detected in selected documents.
                      </TableCell>
                    </TableRow>
                  ) : (
                    fieldKeys.map((key) => {
                      const values = selectedDocs.map((d) => {
                        const match = d.extracted_fields.find((f) => f.field_name === key);
                        return match ? `${match.field_value} (p.${match.source_page})` : "Missing";
                      });
                      const normValues = new Set(
                        selectedDocs.map((d) => {
                          const match = d.extracted_fields.find((f) => f.field_name === key);
                          return match?.normalized_value || "__MISSING__";
                        })
                      );
                      const hasDiff = selectedDocs.length > 1 && normValues.size > 1;

                      return (
                        <TableRow key={key}>
                          <TableCell className="font-medium capitalize text-foreground">
                            {key.replace(/_/g, " ")}
                          </TableCell>
                          {values.map((val, idx) => (
                            <TableCell
                              key={idx}
                              className={`font-mono text-xs tabular-nums ${
                                val === "Missing"
                                  ? "text-[#d97706]"
                                  : hasDiff
                                  ? "text-[#dc2626] font-semibold"
                                  : "text-foreground"
                              }`}
                            >
                              {val}
                            </TableCell>
                          ))}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
