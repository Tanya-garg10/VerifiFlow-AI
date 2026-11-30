import io
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pymupdf as fitz  # PyMuPDF
from PIL import Image
import pytesseract
from docx import Document as DocxDocument


def _ocr_pil_image(img: Image.Image) -> str:
    try:
        return pytesseract.image_to_string(img) or ""
    except Exception as exc:
        return f"[OCR unavailable: {exc}]"


def extract_document_text(file_path: Path, mime_type: str) -> Dict[str, Any]:
    """
    Extracts text page-by-page from PDF, PNG, JPG/JPEG, or DOCX files.
    Falls back to Tesseract OCR for scanned PDF pages or image files.
    """
    suffix = file_path.suffix.lower()
    pages: List[Dict[str, Any]] = []
    methods_used = set()

    if suffix == ".pdf" or mime_type == "application/pdf":
        doc = fitz.open(str(file_path))
        try:
            for idx, page in enumerate(doc, start=1):
                text = (page.get_text("text") or "").strip()
                method = "pymupdf"
                if len(text) < 25:
                    # Scanned or image-based PDF page: render at 250 DPI and run Tesseract OCR
                    pix = page.get_pixmap(dpi=250)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    ocr_text = _ocr_pil_image(img).strip()
                    if ocr_text and not ocr_text.startswith("[OCR unavailable:"):
                        text = ocr_text
                        method = "tesseract_ocr"
                    elif not text:
                        text = ocr_text
                        method = "tesseract_ocr"
                methods_used.add(method)
                pages.append({"page": idx, "text": text, "method": method})
        finally:
            doc.close()

    elif suffix in {".png", ".jpg", ".jpeg"} or mime_type.startswith("image/"):
        img = Image.open(str(file_path))
        text = _ocr_pil_image(img).strip()
        methods_used.add("tesseract_ocr")
        pages.append({"page": 1, "text": text, "method": "tesseract_ocr"})

    elif suffix == ".docx" or "wordprocessingml" in mime_type:
        docx_doc = DocxDocument(str(file_path))
        chunks: List[str] = []
        for para in docx_doc.paragraphs:
            if para.text.strip():
                chunks.append(para.text.strip())
        for table in docx_doc.tables:
            for row in table.rows:
                row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_cells:
                    chunks.append(" | ".join(row_cells))
        full_docx_text = "\n".join(chunks)
        methods_used.add("python_docx")
        pages.append({"page": 1, "text": full_docx_text, "method": "python_docx"})

    else:
        raise ValueError(f"Unsupported document format: {suffix or mime_type}")

    combined_text = "\n\n".join(
        f"--- Page {p['page']} ---\n{p['text']}" for p in pages
    ).strip()

    if not methods_used:
        primary_method = "unknown"
    elif len(methods_used) == 1:
        primary_method = next(iter(methods_used))
    else:
        primary_method = "+".join(sorted(methods_used))

    return {
        "page_count": max(1, len(pages)),
        "extraction_method": primary_method,
        "pages": pages,
        "raw_text": combined_text,
    }


def detect_document_type(text: str, filename: str = "") -> str:
    lowered = f"{filename}\n{text}".lower()
    scores = {
        "purchase_order": 0,
        "invoice": 0,
        "contract": 0,
        "receipt": 0,
        "delivery_note": 0,
    }

    if re.search(r"\bpurchase\s+order\b|\bpo\s*(number|no|#|:)", lowered):
        scores["purchase_order"] += 5
    if "authorized budget" in lowered or "approved cap" in lowered or "requisition" in lowered:
        scores["purchase_order"] += 2

    if re.search(r"\btax\s+invoice\b|\binvoice\b|\binv[-\s#:]", lowered):
        scores["invoice"] += 5
    if "amount due" in lowered or "bill to" in lowered or "due date" in lowered:
        scores["invoice"] += 2

    if re.search(r"\bmaster\s+service\s+agreement\b|\bcontract\b|\bindemnity\b|\beffective\s+date\b", lowered):
        scores["contract"] += 5

    if re.search(r"\breceipt\b|\bpayment\s+received\b|\bpaid\s+in\s+full\b", lowered):
        scores["receipt"] += 4

    if re.search(r"\bdelivery\s+challan\b|\bgoods\s+receipt\b|\bgrn\b|\bpacking\s+slip\b", lowered):
        scores["delivery_note"] += 5

    best_type, best_score = max(scores.items(), key=lambda x: x[1])
    return best_type if best_score > 0 else "unknown"


def _normalize_amount(raw: str) -> str:
    cleaned = re.sub(r"[^\d.]", "", raw)
    if not cleaned:
        return ""
    try:
        val = float(cleaned)
        return f"{val:.2f}"
    except ValueError:
        return ""


def _find_in_pages(pages: List[Dict[str, Any]], patterns: List[str]) -> Optional[Tuple[str, int, str]]:
    for page in pages:
        text = page.get("text", "")
        page_num = page.get("page", 1)
        for pat in patterns:
            match = re.search(pat, text, re.IGNORECASE | re.MULTILINE)
            if match:
                val = match.group(1).strip()
                # Grab surrounding line as evidence snippet
                start = text.rfind("\n", 0, match.start())
                end = text.find("\n", match.end())
                snippet = text[0 if start == -1 else start + 1 : len(text) if end == -1 else end].strip()
                return val, page_num, snippet[:240]
    return None


def extract_structured_fields(
    pages: List[Dict[str, Any]],
    doc_type: str,
) -> List[Dict[str, Any]]:
    """
    Deterministic structured field extraction with exact page number and evidence quote.
    Never invents missing values.
    """
    fields: List[Dict[str, Any]] = []

    def add_field(
        name: str,
        value: str,
        page: int,
        snippet: str,
        normalized: str = "",
        confidence: float = 0.94,
    ):
        if not value:
            return
        fields.append(
            {
                "field_name": name,
                "field_value": value,
                "normalized_value": normalized or value,
                "confidence": confidence,
                "source_page": page,
                "evidence_snippet": snippet,
            }
        )

    # Document number
    doc_num_patterns = [
        r"(?:Invoice\s*(?:Number|No\.?|#)|INV\s*(?:No\.?|#))\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
        r"(?:Purchase\s*Order\s*(?:Number|No\.?|#)|PO\s*(?:Number|No\.?|#))\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
        r"(?:Contract\s*(?:ID|Number|No\.?)|Agreement\s*No\.?)\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
        r"(?:Receipt\s*(?:Number|No\.?|#))\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
        r"(?:Document\s*(?:Number|No\.?|ID))\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
    ]
    res = _find_in_pages(pages, doc_num_patterns)
    if res:
        add_field("document_number", res[0], res[1], res[2], res[0].upper(), 0.97)

    # PO Reference (important for Invoices referencing a PO)
    po_ref_patterns = [
        r"(?:PO\s*Ref(?:erence)?|Purchase\s*Order\s*Ref(?:erence)?|Order\s*Ref(?:erence)?|Against\s*PO)\s*[:\-]?\s*([A-Z0-9\-/]{3,32})",
    ]
    if doc_type != "purchase_order":
        res = _find_in_pages(pages, po_ref_patterns)
        if res:
            add_field("po_reference", res[0], res[1], res[2], res[0].upper(), 0.95)
    elif res:
        add_field("po_reference", res[0], res[1], res[2], res[0].upper(), 0.97)

    # Vendor name
    vendor_patterns = [
        r"(?:Vendor(?:\s*Name)?|Supplier(?:\s*Name)?|Billed\s*By|From\s*Vendor|Seller)\s*[:\-]\s*([A-Za-z0-9&.,'() \-]{2,80})",
    ]
    res = _find_in_pages(pages, vendor_patterns)
    if res:
        cleaned_vendor = re.sub(r"\s{2,}", " ", res[0]).strip(" .,-")
        add_field("vendor_name", cleaned_vendor, res[1], res[2], cleaned_vendor.lower(), 0.94)

    # Buyer / Bill To
    buyer_patterns = [
        r"(?:Bill\s*To|Buyer|Issued\s*By|Customer)\s*[:\-]\s*([A-Za-z0-9&.,'() \-]{2,80})",
    ]
    res = _find_in_pages(pages, buyer_patterns)
    if res:
        cleaned_buyer = re.sub(r"\s{2,}", " ", res[0]).strip(" .,-")
        add_field("buyer_name", cleaned_buyer, res[1], res[2], cleaned_buyer.lower(), 0.91)

    # Issue Date
    date_patterns = [
        r"(?:Invoice\s*Date|PO\s*Date|Order\s*Date|Issue\s*Date|Date\s*of\s*Issue|Date)\s*[:\-]\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}[/\-][0-9]{1,2}[/\-][0-9]{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
    ]
    res = _find_in_pages(pages, date_patterns)
    if res:
        add_field("issue_date", res[0], res[1], res[2], res[0], 0.95)

    # Due Date
    due_patterns = [
        r"(?:Due\s*Date|Payment\s*Due|Valid\s*Until|Delivery\s*Date)\s*[:\-]\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}[/\-][0-9]{1,2}[/\-][0-9]{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
    ]
    res = _find_in_pages(pages, due_patterns)
    if res:
        add_field("due_date", res[0], res[1], res[2], res[0], 0.93)

    # Currency detection
    currency = "INR"
    full_text = "\n".join(p.get("text", "") for p in pages)
    if re.search(r"\bRs\.?|INR|₹", full_text):
        currency = "INR"
    elif re.search(r"\bUSD|\$", full_text):
        currency = "USD"
    elif re.search(r"\bEUR|€", full_text):
        currency = "EUR"

    # Subtotal
    subtotal_patterns = [
        r"(?:Subtotal|Sub[-\s]Total|Base\s*Amount)\s*[:\-]?\s*(?:Rs\.?|INR|USD|EUR|\$|₹)?\s*([\d,]+(?:\.\d{1,2})?)",
    ]
    res = _find_in_pages(pages, subtotal_patterns)
    if res:
        norm = _normalize_amount(res[0])
        if norm:
            add_field("subtotal", f"{currency} {res[0]}", res[1], res[2], norm, 0.93)

    # Tax Amount
    tax_patterns = [
        r"(?:Tax(?:\s*\(\d+%\))?|GST(?:\s*\(\d+%\))?|VAT(?:\s*\(\d+%\))?)\s*[:\-]?\s*(?:Rs\.?|INR|USD|EUR|\$|₹)?\s*([\d,]+(?:\.\d{1,2})?)",
    ]
    res = _find_in_pages(pages, tax_patterns)
    if res:
        norm = _normalize_amount(res[0])
        if norm:
            add_field("tax_amount", f"{currency} {res[0]}", res[1], res[2], norm, 0.92)

    # Total Amount
    total_patterns = [
        r"(?:\bGrand\s*Total|\bTotal\s*Invoice\s*Amount|\bTotal\s*PO\s*Amount|\bApproved\s*(?:PO\s*)?Total|\bTotal\s*Amount|\bAmount\s*Payable|\bTotal)\s*[:\-]?\s*(?:Rs\.?|INR|USD|EUR|\$|₹)?\s*([\d,]+(?:\.\d{1,2})?)",
    ]
    res = _find_in_pages(pages, total_patterns)
    if res:
        norm = _normalize_amount(res[0])
        if norm:
            display_val = f"Rs. {res[0]}" if currency == "INR" else f"{currency} {res[0]}"
            add_field("total_amount", display_val, res[1], res[2], norm, 0.97)
            add_field("currency", currency, res[1], res[2], currency, 0.95)

    # GSTIN / Tax ID
    gstin_patterns = [
        r"(?:GSTIN|Tax\s*ID|TIN|VAT\s*ID)\s*[:\-]?\s*([A-Z0-9\-]{8,20})",
    ]
    res = _find_in_pages(pages, gstin_patterns)
    if res:
        add_field("tax_id", res[0], res[1], res[2], res[0].upper(), 0.95)

    # Payment Terms
    terms_patterns = [
        r"(?:Payment\s*Terms|Terms)\s*[:\-]\s*(Net\s*\d+|Due\s*on\s*Receipt|[A-Za-z0-9 ,\-]{3,40})",
    ]
    res = _find_in_pages(pages, terms_patterns)
    if res:
        add_field("payment_terms", res[0], res[1], res[2], res[0].lower(), 0.90)

    # Authorized Signature / Approval
    sig_patterns = [
        r"(?:Authorized\s*(?:By|Signatory|Signature)|Approved\s*By)\s*[:\-]\s*([A-Za-z0-9 .,\-]{2,60})",
    ]
    res = _find_in_pages(pages, sig_patterns)
    if res:
        add_field("authorized_by", res[0], res[1], res[2], res[0], 0.90)

    return fields
