import React from "react";
import { ArrowRight, CheckCircle2, FileSearch, GitCompare, ShieldCheck } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";

interface LandingPageProps {
  onGetStarted: () => void;
  onTryDemo: () => void;
}

export function LandingPage({ onGetStarted, onTryDemo }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-xs border-b border-border">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
          >
            VerifiFlow AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground">
            <a href="#capabilities" className="hover:text-foreground transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#pipeline" className="hover:text-foreground transition-colors whitespace-nowrap shrink-0">
              Pipeline
            </a>
            <a href="#adaption" className="hover:text-foreground transition-colors whitespace-nowrap shrink-0">
              Adaption AI
            </a>
            <a href="#demo" className="hover:text-foreground transition-colors whitespace-nowrap shrink-0">
              Demo Case
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Button size="sm" onClick={onGetStarted}>
              <span>Sign In</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="max-w-[1280px] mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium tracking-wide text-[#1d4ed8]">
              Document Intelligence · Cross-Document Audit · Adaption AI
            </p>
            <h1
              className="font-display font-bold tracking-tight text-foreground leading-[1.1] max-w-xl"
              style={{ fontSize: "clamp(2.25rem, 4vw, 3.5rem)", textWrap: "balance" }}
            >
              Verify financial documents with page-level evidence.
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-xl">
              VerifiFlow AI extracts structured fields from invoices, purchase orders, contracts, and scanned receipts, compares records across documents, and produces audit-ready verification reports backed by deterministic rules and Adaption AI.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Button size="lg" onClick={onGetStarted}>
                <span>Open Verification Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <button
                type="button"
                onClick={onTryDemo}
                className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-[#1d4ed8] transition-colors whitespace-nowrap cursor-pointer px-2 py-2"
              >
                Inspect Rs. 45,000 vs Rs. 40,000 Demo
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-border bg-secondary">
              <img
                src="/src/assets/images/hero_audit_studio_1796051533968.jpg"
                alt="Financial compliance analyst reviewing printed procurement contracts in sunlit workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Proof Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12 pt-10 border-t border-border">
          <div className="p-4">
            <p className="font-mono text-2xl font-semibold text-foreground tabular-nums">PDF · OCR · DOCX</p>
            <p className="text-sm text-muted-foreground mt-1">
              PyMuPDF text extraction with automatic Tesseract OCR fallback on scanned pages
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono text-2xl font-semibold text-foreground tabular-nums">4 Stages</p>
            <p className="text-sm text-muted-foreground mt-1">
              Understanding, deterministic cross-checks, anomaly explanation, and PDF report output
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono text-2xl font-semibold text-[#1d4ed8] tabular-nums">Page-Indexed</p>
            <p className="text-sm text-muted-foreground mt-1">
              Every extracted field and discrepancy links to its exact document name and page number
            </p>
          </div>
          <div className="p-4">
            <p className="font-mono text-2xl font-semibold text-[#6d28d9] tabular-nums">Adaption SDK</p>
            <p className="text-sm text-muted-foreground mt-1">
              Adaptive Data dataset ingestion, optimization tracking, and inference integration
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Grid */}
      <section id="capabilities" className="bg-white border-y border-border py-20">
        <div className="max-w-[1280px] mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl font-bold tracking-tight text-foreground">
              Built for procurement, finance, and compliance audit teams
            </h2>
            <p className="text-base text-muted-foreground mt-3">
              Deterministic verification checks remain strictly separated from AI-generated explanations so auditors always know what was calculated versus inferred.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Card className="lg:col-span-7 p-8 flex flex-col justify-between bg-[#faf9f6]">
              <div>
                <div className="flex items-center gap-3 text-sm font-medium text-[#1d4ed8] mb-4">
                  <GitCompare className="h-4 w-4" />
                  <span>Cross-Document Consistency Engine</span>
                </div>
                <h3 className="font-display text-2xl font-semibold text-foreground">
                  Catch overbilling, missing tax IDs, and date conflicts before disbursement
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed mt-3 max-w-xl">
                  Compare invoices against purchase orders, delivery notes, and master contracts. VerifiFlow computes exact variance amounts, checks chronological validity, validates GSTIN and vendor identity, and routes flagged records into a human sign-off queue.
                </p>
              </div>
              <div className="mt-8 rounded-lg overflow-hidden border border-border aspect-[16/9]">
                <img
                  src="/src/assets/images/document_comparison_visual_1796051534374.jpg"
                  alt="Side-by-side comparison of printed invoice and purchase order"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </Card>

            <div className="lg:col-span-5 flex flex-col gap-6">
              <Card className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 text-sm font-medium text-[#6d28d9] mb-3">
                    <FileSearch className="h-4 w-4" />
                    <span>Evidence Traceability</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    Zero fabricated fields, full source lineage
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mt-2">
                    When a field such as a Tax ID, PO Reference, or Signatory is absent from a document, VerifiFlow explicitly records it as missing rather than guessing.
                  </p>
                </div>
                <p className="text-xs font-mono text-muted-foreground mt-5 pt-4 border-t border-border">
                  Source Quote · Page Number · Confidence Score
                </p>
              </Card>

              <Card className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 text-sm font-medium text-[#1d4ed8] mb-3">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Human-in-the-Loop Sign-Off</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    Approve, escalate, or reject with audit trails
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mt-2">
                    Every verification run stores reviewer decisions, timestamped notes, and exports a multi-section ReportLab PDF audit dossier.
                  </p>
                </div>
                <p className="text-xs font-mono text-muted-foreground mt-5 pt-4 border-t border-border">
                  SQLite Persistence · ReportLab PDF Export
                </p>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Stage Pipeline */}
      <section id="pipeline" className="max-w-[1280px] mx-auto px-6 py-20">
        <div className="max-w-2xl mb-12">
          <h2 className="font-display text-3xl font-bold tracking-tight text-foreground">
            Four independent verification stages
          </h2>
          <p className="text-base text-muted-foreground mt-3">
            Each stage executes sequentially and records structured outputs for complete audit transparency.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              num: "01. Document Understanding",
              desc: "Extracts raw text via PyMuPDF, Tesseract OCR, or python-docx, classifies document type, and normalizes structured financial fields.",
            },
            {
              num: "02. Consistency Validation",
              desc: "Runs deterministic rules comparing totals, line-item math, vendor names, GSTIN codes, and PO-to-Invoice dates across files.",
            },
            {
              num: "03. Anomaly Analysis",
              desc: "Invokes Adaption AI inference when configured to synthesize risk context strictly from Stage 1 and Stage 2 verified evidence.",
            },
            {
              num: "04. Report Generation",
              desc: "Assigns overall verdict and risk tier, builds prioritized action recommendations, and compiles a downloadable ReportLab PDF.",
            },
          ].map((stage) => (
            <Card key={stage.num} className="p-6 flex flex-col justify-between bg-white">
              <div>
                <h3 className="font-display text-base font-semibold text-foreground">{stage.num}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mt-3">{stage.desc}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Adaption AI & Demo Case */}
      <section id="adaption" className="bg-white border-t border-border py-20">
        <div id="demo" className="max-w-[1280px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-medium text-[#6d28d9]">
              Official Adaption AI Adaptive Data Integration
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-foreground">
              Real Adaptive Data ingestion and live synthetic discrepancy detection
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              VerifiFlow ships with a 20-row synthetic verification training dataset (`instruction` and `response` columns) ready for Adaption SDK upload, status polling, Adaptive Data transformation, and real evaluation retrieval—plus an interactive demo comparing a Rs. 45,000 invoice against a Rs. 40,000 purchase order.
            </p>
            <ul className="space-y-2.5 pt-2 text-sm text-foreground">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                <span>Live Adaption status tracking without fabricated metrics</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                <span>Rs. 5,000 (+12.50%) unapproved surcharge caught on Invoice Page 1</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#1d4ed8] mt-0.5 shrink-0" />
                <span>Instant PDF audit report generation and human review sign-off</span>
              </li>
            </ul>
          </div>

          <Card className="lg:col-span-6 p-8 bg-[#faf9f6]">
            <div className="flex items-center justify-between border-b border-border pb-4 mb-5">
              <div>
                <p className="text-xs text-muted-foreground">Synthetic Demo Scenario</p>
                <p className="font-display text-lg font-semibold text-foreground">
                  PO-2026-882 vs INV-2026-104
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#dc2626]">DISCREPANCY</span>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-muted-foreground">Purchase Order Approved Total</span>
                <span className="font-mono font-medium tabular-nums">Rs. 40,000.00</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-muted-foreground">Invoice Billed Total</span>
                <span className="font-mono font-semibold text-[#dc2626] tabular-nums">Rs. 45,000.00</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-muted-foreground">Detected Variance</span>
                <span className="font-mono font-semibold text-[#dc2626] tabular-nums">+Rs. 5,000.00 (+12.50%)</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Evidence Source</span>
                <span className="font-mono text-xs text-foreground">INV-2026-104 · Page 1</span>
              </div>
            </div>
            <div className="mt-6">
              <Button className="w-full" onClick={onTryDemo}>
                <span>Run Live Demo Verification Now</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-border py-8 bg-background">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>VerifiFlow AI — Document Intelligence & Verification Platform</span>
          <span>Built with FastAPI, SQLAlchemy, React, PyMuPDF, Tesseract OCR, ReportLab & Adaption AI</span>
        </div>
      </footer>
    </div>
  );
}
