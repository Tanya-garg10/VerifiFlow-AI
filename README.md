# VerifiFlow AI

**VerifiFlow AI** is an AI-powered document intelligence, cross-document verification, and Adaptive Data platform built for financial, procurement, and compliance audits.

## Core Capabilities

- **Document Ingestion & OCR**: Accepts PDF, PNG, JPG/JPEG, and DOCX uploads. Extracts text page-by-page using **PyMuPDF**, automatically runs **Tesseract OCR** on scanned PDF pages and images, and parses Word tables/paragraphs via **python-docx**.
- **Structured Field Extraction & Traceability**: Identifies document types (`invoice`, `purchase_order`, `contract`, `receipt`, `delivery_note`) and extracts vendor, tax ID, dates, totals, and PO references with exact source page numbers and quoted snippets. Missing fields are never fabricated.
- **4-Stage Verification Pipeline**:
  1. **Stage 1 — Document Understanding**: Normalizes extracted fields and flags missing mandatory compliance fields.
  2. **Stage 2 — Consistency Validation**: Runs deterministic cross-document checks for amount variances, arithmetic errors, chronological date inversions, vendor/GSTIN mismatches, and currency mismatches.
  3. **Stage 3 — Anomaly Analysis**: Calls the official **Adaption AI** Responses API (`client.responses.create`) when `ADAPTION_API_KEY` is configured, keeping deterministic findings strictly separated from AI-generated explanations.
  4. **Stage 4 — Report Generation**: Computes overall verdict and risk tier, supports human review sign-off (`approved`, `escalated`, `rejected`), and exports multi-section **ReportLab** PDF audit reports.
- **Adaption AI Adaptive Data Integration** (`backend/app/services/adaption_service.py`):
  - Uses the official `adaption` Python SDK (`v0.20.0+`).
  - Uploads `backend/data/verification_training_data.csv` (`instruction` and `response` columns).
  - Polls dataset ingestion (`client.datasets.get_status`), launches Adaptive Data (`client.datasets.run`), waits for completion (`client.datasets.wait_for_completion`), and retrieves real evaluation metrics (`client.datasets.get` / `client.datasets.get_evaluation`).
  - Never fabricates API responses or evaluation scores if credentials are absent or an API call fails.
- **Synthetic Demo Scenario**:
  - Generates two synthetic PDF documents (`SYNTHETIC_PurchaseOrder_PO-2026-882.pdf` for **Rs. 40,000** and `SYNTHETIC_Invoice_INV-2026-104.pdf` for **Rs. 45,000**) with an intentional **Rs. 5,000 (+12.50%)** unapproved surcharge discrepancy.

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui primitives, Recharts, Lucide icons, Sonner
- **Backend**: Python 3.11, FastAPI, Uvicorn, SQLAlchemy, SQLite
- **Document & AI Engines**: Official `adaption` Python SDK, PyMuPDF (`pymupdf`), Tesseract OCR (`pytesseract`), `python-docx`, ReportLab

## Local Setup Instructions

### Prerequisites
- Node.js 20+
- Python 3.11+
- Tesseract OCR binary (`tesseract-ocr` on Linux, `brew install tesseract` on macOS)

### 1. Environment Variables
Copy `.env.example` to `.env` and configure your server-side secrets:
```bash
cp .env.example .env
# Set ADAPTION_API_KEY=your_adaption_api_key
```

### 2. Backend Setup
```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

### 3. Frontend Setup
```bash
npm install
```

### 4. Run Full-Stack Development Server
```bash
npm run dev
```
This launches FastAPI (`uvicorn app.main:app`) on internal port `8001` and serves the React + Vite frontend with `/api/*` proxying on `http://localhost:3000`.

### 5. Run Backend Tests
```bash
backend/.venv/bin/pytest backend/tests/test_verififlow.py -v
```

## Render Deployment Instructions

### Option A: Single Web Service (Node + Python)
1. Use a Dockerfile or Render build command installing Node, Python 3.11, `tesseract-ocr`, `npm install`, `npm run build`, and `pip install -r backend/requirements.txt`.
2. Set Start Command: `npm start`
3. Configure Environment Variables in Render Dashboard:
   - `ADAPTION_API_KEY` (Secret)
   - `JWT_SECRET` (Generate strong random value)
   - `NODE_ENV=production`

### Option B: Split Services (Render Python Web Service + Static Site)
1. **Backend Web Service**:
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Env Vars: `ADAPTION_API_KEY`, `JWT_SECRET`, `DATABASE_URL`
2. **Frontend Static Site**:
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Add rewrite rule forwarding `/api/*` to your Render backend URL.
