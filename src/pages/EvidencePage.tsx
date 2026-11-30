import React, { useEffect, useState } from "react";
import { FileSearch, FileText } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { api } from "@/src/lib/api";
import type { DocumentItem, VerificationJob } from "@/src/types/api";

interface EvidencePageProps {
  selectedJobId: number | null;
}

export function EvidencePage({ selectedJobId }: EvidencePageProps) {
  const [jobs, setJobs] = useState<VerificationJob[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [activeJobId, setActiveJobId] = useState<number | null>(selectedJobId);
  const [activeDocId, setActiveDocId] = useState<number | null>(null);
  const [activePageNum, setActivePageNum] = useState<number>(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [jobList, docList] = await Promise.all([
          api.listVerificationJobs(),
          api.listDocuments(),
        ]);
        setJobs(jobList);
        setDocuments(docList);
        const chosenJob =
          (selectedJobId ? jobList.find((j) => j.id === selectedJobId) : null) ||
          jobList[0] ||
          null;
        setActiveJobId(chosenJob ? chosenJob.id : null);
        if (docList.length > 0) {
          setActiveDocId(docList[0].id);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load evidence records");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [selectedJobId]);

  const activeJob = jobs.find((j) => j.id === activeJobId) || null;
  const activeDoc = documents.find((d) => d.id === activeDocId) || documents[0] || null;
  const pageData =
    activeDoc?.pages.find((p) => p.page === activePageNum) || activeDoc?.pages[0] || null;

  if (loading) {
    return <Card className="p-8 h-64 animate-pulse bg-white" />;
  }

  return (
    <div className="space-y-6">
      {/* Job Findings Evidence Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Verification Findings Traceability</CardTitle>
            <CardDescription>
              Every finding maps directly to its source document, page number, and quoted text
            </CardDescription>
          </div>
          {jobs.length > 0 && (
            <select
              aria-label="Filter by verification job"
              value={activeJob?.id || ""}
              onChange={(e) => setActiveJobId(Number(e.target.value))}
              className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground max-w-[300px]"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  Job #{j.id} — {j.title}
                </option>
              ))}
            </select>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {!activeJob || activeJob.findings.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No findings available to trace. Select a verification job with detected findings.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Finding</TableHead>
                  <TableHead>Document & Page</TableHead>
                  <TableHead>Evidence Quote</TableHead>
                  <TableHead>Expected vs Actual</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeJob.findings.map((f) => (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer"
                    onClick={() => {
                      if (f.document_id) {
                        setActiveDocId(f.document_id);
                        setActivePageNum(f.page_number || 1);
                      }
                    }}
                  >
                    <TableCell>
                      <p className="font-medium text-foreground">{f.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.severity.toUpperCase()} · {f.source_origin === "adaption_ai" ? "Adaption AI" : "Deterministic"}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-foreground">
                      {f.document_name || "Cross-Doc"} · Page {f.page_number}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-md">
                      {f.evidence_quote || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {f.expected_value || f.actual_value
                        ? `${f.expected_value || "—"} → ${f.actual_value || "—"}`
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Source Document & Page Text Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Document Field Lineage</CardTitle>
            <CardDescription>
              Select a document to inspect every extracted field and its exact source snippet
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
            ) : (
              <>
                <select
                  aria-label="Select source document"
                  value={activeDoc?.id || ""}
                  onChange={(e) => {
                    setActiveDocId(Number(e.target.value));
                    setActivePageNum(1);
                  }}
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm text-foreground"
                >
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.filename} ({d.doc_type.replace("_", " ")})
                    </option>
                  ))}
                </select>

                {activeDoc && (
                  <div className="divide-y divide-border border border-border rounded-lg">
                    {activeDoc.extracted_fields.map((field) => (
                      <button
                        key={field.id}
                        type="button"
                        onClick={() => setActivePageNum(field.source_page)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#faf9f6] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="capitalize font-medium">
                            {field.field_name.replace(/_/g, " ")}
                          </span>
                          <span className="font-mono">
                            Page {field.source_page} · {Math.round(field.confidence * 100)}%
                          </span>
                        </div>
                        <p className="text-sm font-medium text-foreground mt-0.5">{field.field_value}</p>
                        <p className="text-xs font-mono text-muted-foreground mt-1 truncate">
                          “{field.evidence_snippet}”
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Source Page Text Viewer</CardTitle>
              <CardDescription>
                {activeDoc
                  ? `${activeDoc.filename} · Method: ${activeDoc.extraction_method}`
                  : "Select a document"}
              </CardDescription>
            </div>
            {activeDoc && activeDoc.pages.length > 0 && (
              <div className="flex items-center gap-1.5">
                {activeDoc.pages.map((p) => (
                  <button
                    key={p.page}
                    type="button"
                    onClick={() => setActivePageNum(p.page)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer ${
                      (pageData?.page || 1) === p.page
                        ? "bg-[#1d4ed8] text-white"
                        : "bg-secondary text-foreground hover:bg-[#e5e3dc]"
                    }`}
                  >
                    p.{p.page}
                  </button>
                ))}
              </div>
            )}
          </CardHeader>
          <CardContent>
            {!pageData ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                <FileSearch className="h-7 w-7 mx-auto mb-2 text-muted-foreground" />
                No extracted page content available.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Page {pageData.page}
                  </span>
                  <span className="font-mono">Extractor: {pageData.method}</span>
                </div>
                <pre className="text-xs font-mono bg-[#faf9f6] border border-border rounded-lg p-4 max-h-[420px] overflow-y-auto whitespace-pre-wrap leading-relaxed text-foreground">
                  {pageData.text || "No text found on this page."}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
