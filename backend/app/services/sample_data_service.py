from pathlib import Path
from typing import List, Tuple
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.config import SAMPLES_DIR


def ensure_synthetic_demo_pdfs() -> List[Tuple[Path, str]]:
    """
    Generates crisp, realistic synthetic PDF sample documents (Invoice Rs. 45,000 vs
    Purchase Order Rs. 40,000) clearly labeled as synthetic demo data.
    """
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    invoice_path = SAMPLES_DIR / "SYNTHETIC_Invoice_INV-2026-104.pdf"
    po_path = SAMPLES_DIR / "SYNTHETIC_PurchaseOrder_PO-2026-882.pdf"

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=16,
        textColor=colors.HexColor("#18181b"),
    )
    banner_style = ParagraphStyle(
        "SyntheticBanner",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        textColor=colors.HexColor("#6d28d9"),
        spaceAfter=10,
    )
    body_style = ParagraphStyle(
        "DocBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#27272a"),
    )

    # 1. Synthetic Purchase Order (Rs. 40,000)
    po_doc = SimpleDocTemplate(str(po_path), pagesize=A4, topMargin=0.7 * inch)
    po_story = [
        Paragraph("SYNTHETIC SAMPLE DATA — FOR VERIFLOW AI DEMONSTRATION ONLY", banner_style),
        Paragraph("PURCHASE ORDER", title_style),
        Spacer(1, 8),
        Paragraph("Purchase Order Number: PO-2026-882", body_style),
        Paragraph("PO Date: 2026-03-10", body_style),
        Paragraph("Delivery Date: 2026-03-25", body_style),
        Paragraph("Buyer: VerifiFlow Enterprise Operations Pvt Ltd", body_style),
        Paragraph("Vendor: Apex Precision Components Pvt Ltd", body_style),
        Paragraph("GSTIN: 27AABCA9012R1Z5", body_style),
        Paragraph("Payment Terms: Net 30", body_style),
        Spacer(1, 14),
    ]
    po_table = Table(
        [
            ["Item Code", "Description", "Qty", "Unit Price", "Line Total"],
            ["APC-101", "CNC Machined Flange Assembly", "20", "Rs. 1,500", "Rs. 30,000"],
            ["APC-204", "Thermal Calibration Seal Kit", "10", "Rs. 1,000", "Rs. 10,000"],
            ["", "", "", "Subtotal:", "Rs. 40,000"],
            ["", "", "", "Tax (0% Exempt):", "Rs. 0"],
            ["", "", "", "Approved PO Total:", "Rs. 40,000"],
        ],
        colWidths=[1.0 * inch, 2.4 * inch, 0.6 * inch, 1.2 * inch, 1.3 * inch],
    )
    po_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1d4ed8")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (3, 5), (4, 5), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, 2), 0.5, colors.HexColor("#d4d4d8")),
                ("LINEABOVE", (3, 5), (4, 5), 1, colors.HexColor("#18181b")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    po_story.extend([po_table, Spacer(1, 18), Paragraph("Authorized By: R. Deshmukh, VP Procurement", body_style)])
    po_doc.build(po_story)

    # 2. Synthetic Invoice (Rs. 45,000 — deliberate Rs. 5,000 discrepancy)
    inv_doc = SimpleDocTemplate(str(invoice_path), pagesize=A4, topMargin=0.7 * inch)
    inv_story = [
        Paragraph("SYNTHETIC SAMPLE DATA — FOR VERIFLOW AI DEMONSTRATION ONLY", banner_style),
        Paragraph("TAX INVOICE", title_style),
        Spacer(1, 8),
        Paragraph("Invoice Number: INV-2026-104", body_style),
        Paragraph("PO Reference: PO-2026-882", body_style),
        Paragraph("Invoice Date: 2026-03-22", body_style),
        Paragraph("Due Date: 2026-04-21", body_style),
        Paragraph("Vendor: Apex Precision Components Pvt Ltd", body_style),
        Paragraph("Bill To: VerifiFlow Enterprise Operations Pvt Ltd", body_style),
        Paragraph("GSTIN: 27AABCA9012R1Z5", body_style),
        Paragraph("Payment Terms: Net 30", body_style),
        Spacer(1, 14),
    ]
    inv_table = Table(
        [
            ["Item Code", "Description", "Qty", "Unit Price", "Line Total"],
            ["APC-101", "CNC Machined Flange Assembly", "20", "Rs. 1,500", "Rs. 30,000"],
            ["APC-204", "Thermal Calibration Seal Kit", "10", "Rs. 1,000", "Rs. 10,000"],
            ["APC-999", "Unapproved Expedited Handling Surcharge", "1", "Rs. 5,000", "Rs. 5,000"],
            ["", "", "", "Subtotal:", "Rs. 45,000"],
            ["", "", "", "Tax (0% Exempt):", "Rs. 0"],
            ["", "", "", "Total Invoice Amount:", "Rs. 45,000"],
        ],
        colWidths=[1.0 * inch, 2.4 * inch, 0.6 * inch, 1.2 * inch, 1.3 * inch],
    )
    inv_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#18181b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (3, 6), (4, 6), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, 3), 0.5, colors.HexColor("#d4d4d8")),
                ("LINEABOVE", (3, 6), (4, 6), 1, colors.HexColor("#18181b")),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    inv_story.extend([inv_table, Spacer(1, 18), Paragraph("Authorized Signatory: Apex Precision Billing Desk", body_style)])
    inv_doc.build(inv_story)

    return [
        (po_path, "application/pdf"),
        (invoice_path, "application/pdf"),
    ]
