import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  GitCompare,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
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
import type { DocumentItem } from "@/src/types/api";

interface UploadWorkspacePageProps {
  onNavigate: (page: AppPage) => void;
}

export function UploadWorkspacePage({ onNavigate }: UploadWorkspacePageProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = async () => {
    setLoading(true);
    try {
      const list = await api.listDocuments();
      setDocuments(list);
      if (list.length > 0 && !selectedDoc) {
        setSelectedDoc(list[0]);
      } else if (selectedDoc) {
        const refreshed = list.find((d) => d.id === selectedDoc.id) || list[0] || null;
        setSelectedDoc(refreshed);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      let latest: DocumentItem | null = null;
      for (const file of Array.from(files)) {
        latest = await api.uploadDocument(file);
        toast.success(`Extracted ${latest.filename} (${latest.extracted_fields.length} fields)`);
      }
      await loadDocuments();
      if (latest) setSelectedDoc(latest);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleReExtract = async (docId: number) => {
    try {
      const updated = await api.extractDocument(docId);
      setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
      setSelectedDoc(updated);
      toast.success("Re-extraction complete");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Re-extraction failed");
    }
  };

  const handleDelete = async (docId: number) => {
    try {
      await api.deleteDocument(docId);
      toast.success("Document removed");
      setSelectedDoc((prev) => (prev?.id === docId ? null : prev));
      await loadDocuments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <Card>
        <CardContent className="p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              dragActive ? "border-[#1d4ed8] bg-[#eef2ff]/60" : "border-border bg-[#faf9f6]"
            }`}
          >
            <UploadCloud className="h-9 w-9 text-[#1d4ed8] mx-auto mb-3" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Upload Business Documents for Extraction & OCR
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-lg mx-auto">
              Supports PDF (PyMuPDF + automatic Tesseract OCR fallback), PNG/JPG scanned images, and DOCX contracts. Maximum 20 MB per file.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.docx"
              className="hidden"
              onChange={(e) => void handleFiles(e.target.files)}
            />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <UploadCloud className="h-4 w-4" />
                <span>{uploading ? "Extracting Text & Fields..." : "Select Files"}</span>
              </Button>
              <Button variant="outline" onClick={() => onNavigate("compare")}>
                <GitCompare className="h-4 w-4" />
                <span>Compare Documents</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Split Workspace: Uploaded Files + Extracted Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Document Repository</CardTitle>
              <CardDescription>Click a document to inspect extracted fields and raw OCR text</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => void loadDocuments()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 text-sm text-muted-foreground">Loading documents...</div>
            ) : documents.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No documents uploaded yet. Drop a PDF, image, or DOCX file above.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Filename</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Extraction</TableHead>
                    <TableHead className="text-right">Fields</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => {
                    const active = selectedDoc?.id === doc.id;
                    return (
                      <TableRow
                        key={doc.id}
                        className={active ? "bg-[#eef2ff]/60 cursor-pointer" : "cursor-pointer"}
                        onClick={() => setSelectedDoc(doc)}
                      >
                        <TableCell className="font-medium text-foreground max-w-[210px] truncate">
                          <div>{doc.filename}</div>
                          <div className="text-xs text-muted-foreground">
                            {doc.page_count} page{doc.page_count === 1 ? "" : "s"}
                            {doc.is_synthetic ? " · Synthetic Demo" : ""}
                          </div>
                        </TableCell>
                        <TableCell className="capitalize text-muted-foreground">
                          {doc.doc_type.replace("_", " ")}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {doc.extraction_method}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {doc.extracted_fields.length}
                        </TableCell>
                        <TableCell className="text-right">
                          <div
                            className="inline-flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => void handleReExtract(doc.id)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
                              title="Re-run extraction"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(doc.id)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-[#dc2626] hover:bg-red-50 cursor-pointer"
                              title="Delete document"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Extraction Inspector</CardTitle>
            <CardDescription>
              {selectedDoc
                ? `${selectedDoc.filename} · Uploaded ${formatDateTime(selectedDoc.created_at)}`
                : "Select a document from the repository"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!selectedDoc ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                <FileText className="h-7 w-7 mx-auto mb-2 text-muted-foreground" />
                Select a file on the left to inspect its structured fields.
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Structured Fields ({selectedDoc.extracted_fields.length})
                  </p>
                  {selectedDoc.extracted_fields.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 border border-border rounded-lg px-3">
                      No structured fields matched deterministic patterns. Inspect raw text below.
                    </p>
                  ) : (
                    <div className="divide-y divide-border border border-border rounded-lg">
                      {selectedDoc.extracted_fields.map((f) => (
                        <div key={f.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-muted-foreground capitalize">
                              {f.field_name.replace(/_/g, " ")} · Page {f.source_page}
                            </p>
                            <p className="text-sm font-medium text-foreground break-words mt-0.5">
                              {f.field_value}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
                            {Math.round(f.confidence * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Extracted Text Preview
                  </p>
                  <pre className="text-xs font-mono bg-[#faf9f6] border border-border rounded-lg p-3.5 max-h-64 overflow-y-auto whitespace-pre-wrap text-foreground">
                    {selectedDoc.raw_text || "No readable text extracted."}
                  </pre>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
