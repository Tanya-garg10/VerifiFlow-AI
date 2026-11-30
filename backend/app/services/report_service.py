import html
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, List, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.config import REPORTS_DIR
from app.models import Document, Finding, VerificationJob


def _esc(val: Any) -> str:
    if val is None:
        return "—"
    text = str(val).strip()
    if not text:
        return "—"
    return html.escape(text, quote=False)


def _wrap_tokens(text: str) -> str:
    """Escape text for ReportLab Paragraph; wrapping is handled natively via splitLongWords."""
    return _esc(text)


def _draw_page_chrome(canvas: Any, doc: Any, job_id: int) -> None:
    canvas.saveState()
    page_w, page_h = A4
    margin = 0.6 * inch

    # Top subtle accent bar
    canvas.setFillColor(colors.HexColor("#1d4ed8"))
    canvas.rect(0, page_h - 6, page_w, 6, fill=1, stroke=0)

    # Footer hairline and text
    canvas.setStrokeColor(colors.HexColor("#e5e3dc"))
    canvas.setLineWidth(0.6)
    canvas.line(margin, 0.48 * inch, page_w - margin, 0.48 * inch)

    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#62626b"))
    canvas.drawString(
        margin,
        0.33 * inch,
        f"VerifiFlow AI Verification Audit Report  |  Job #{job_id}",
    )
    canvas.drawRightString(
        page_w - margin,
        0.33 * inch,
        f"Page {doc.page}",
    )
    canvas.restoreState()


def generate_verification_pdf(
    job: VerificationJob,
    documents: List[Document],
    findings: List[Finding],
    target_path: Optional[Path] = None,
) -> Path:
    if target_path is not None:
        output_path = target_path
    else:
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        filename = f"verififlow_report_job_{job.id}_{timestamp}.pdf"
        output_path = REPORTS_DIR / filename

    margin = 0.6 * inch
    usable_width = A4[0] - (2 * margin)  # ~7.07 inches

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        rightMargin=margin,
        leftMargin=margin,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=f"VerifiFlow AI Verification Report - Job #{job.id}",
    )

    styles = getSampleStyleSheet()
    kicker_style = ParagraphStyle(
        "VerifiKicker",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        textColor=colors.HexColor("#1d4ed8"),
        spaceAfter=3,
    )
    title_style = ParagraphStyle(
        "VerifiTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=19,
        leading=23,
        textColor=colors.HexColor("#18181b"),
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "VerifiSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#52525b"),
        spaceAfter=10,
    )
    section_style = ParagraphStyle(
        "VerifiSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11.5,
        leading=15,
        textColor=colors.HexColor("#18181b"),
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=True,
    )
    body_style = ParagraphStyle(
        "VerifiBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=colors.HexColor("#27272a"),
        spaceAfter=6,
    )
    cell_style = ParagraphStyle(
        "VerifiCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor("#18181b"),
        wordWrap="LTR",
        splitLongWords=1,
    )
    cell_bold_style = ParagraphStyle(
        "VerifiCellBold",
        parent=cell_style,
        fontName="Helvetica-Bold",
    )
    cell_muted_style = ParagraphStyle(
        "VerifiCellMuted",
        parent=cell_style,
        fontSize=8,
        leading=10.5,
        textColor=colors.HexColor("#52525b"),
    )
    header_cell_style = ParagraphStyle(
        "VerifiHeaderCell",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11,
        textColor=colors.white,
    )

    story: List[Any] = []

    # -------------------------------------------------------------------------
    # Header Block
    # -------------------------------------------------------------------------
    story.append(Paragraph("VERIFIFLOW AI  ·  DOCUMENT INTELLIGENCE & AUDIT REPORT", kicker_style))
    story.append(Paragraph(_esc(job.title), title_style))

    any_synthetic = any(d.is_synthetic for d in documents)
    verdict_color = "#16a34a" if job.overall_verdict == "PASS" else "#dc2626"
    generated_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    story.append(
        Paragraph(
            f"Job #{job.id}  ·  Generated {generated_str}  ·  "
            f"<font color='{verdict_color}'><b>Verdict: {_esc(job.overall_verdict)}</b></font>  ·  "
            f"Risk: <b>{_esc(job.risk_level.upper())}</b>",
            subtitle_style,
        )
    )

    if any_synthetic:
        syn_banner = Table(
            [
                [
                    Paragraph(
                        "<b>SYNTHETIC SAMPLE DATA NOTICE:</b> This verification report includes synthetic "
                        "demonstration documents created solely for audit pipeline testing.",
                        ParagraphStyle(
                            "SynWarn",
                            parent=cell_style,
                            textColor=colors.HexColor("#5b21b6"),
                        ),
                    )
                ]
            ],
            colWidths=[usable_width],
        )
        syn_banner.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f5f3ff")),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#ddd6fe")),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(syn_banner)
        story.append(Spacer(1, 10))

    story.append(HRFlowable(width="100%", thickness=0.75, color=colors.HexColor("#e5e3dc")))
    story.append(Spacer(1, 8))

    # -------------------------------------------------------------------------
    # Executive Summary & Job Metadata
    # -------------------------------------------------------------------------
    story.append(Paragraph("1. Executive Summary", section_style))
    story.append(Paragraph(_esc(job.summary or "Verification run completed."), body_style))

    try:
        stage_outputs = json.loads(job.stage_outputs_json or "{}")
    except Exception:
        stage_outputs = {}

    variance = (stage_outputs.get("stage_2_consistency") or {}).get("amount_variance")
    if variance:
        var_table = Table(
            [
                [
                    Paragraph("<b>Expected (Baseline / PO)</b>", cell_muted_style),
                    Paragraph("<b>Actual (Invoice / Target)</b>", cell_muted_style),
                    Paragraph("<b>Detected Variance</b>", cell_muted_style),
                ],
                [
                    Paragraph(f"<b>{_esc(variance.get('expected'))}</b>", cell_style),
                    Paragraph(
                        f"<b><font color='#dc2626'>{_esc(variance.get('actual'))}</font></b>",
                        cell_style,
                    ),
                    Paragraph(
                        f"<b><font color='#dc2626'>{_esc(variance.get('difference'))} "
                        f"({_esc(variance.get('percent_diff'))})</font></b>",
                        cell_style,
                    ),
                ],
            ],
            colWidths=[usable_width * 0.33, usable_width * 0.33, usable_width * 0.34],
        )
        var_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fef2f2")),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#fecaca")),
                    ("LINEAFTER", (0, 0), (1, -1), 0.5, colors.HexColor("#fecaca")),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ]
            )
        )
        story.append(Spacer(1, 4))
        story.append(var_table)
        story.append(Spacer(1, 10))

    meta_rows = [
        [
            Paragraph("<b>Verification Mode</b>", cell_bold_style),
            Paragraph(_esc(job.mode.replace("_", " ").title()), cell_style),
            Paragraph("<b>Overall Verdict</b>", cell_bold_style),
            Paragraph(
                f"<font color='{verdict_color}'><b>{_esc(job.overall_verdict)}</b></font> "
                f"({_esc(job.risk_level.upper())} risk)",
                cell_style,
            ),
        ],
        [
            Paragraph("<b>Adaption AI Inference</b>", cell_bold_style),
            Paragraph(
                _esc(f"Active ({job.adaption_model})")
                if job.adaption_used
                else "Not Executed (Deterministic Checks Only)",
                cell_style,
            ),
            Paragraph("<b>Human Review</b>", cell_bold_style),
            Paragraph(_esc(job.review_status.replace("_", " ").title()), cell_style),
        ],
        [
            Paragraph("<b>Reviewer</b>", cell_bold_style),
            Paragraph(_esc(job.reviewed_by or "Pending Review"), cell_style),
            Paragraph("<b>Reviewed At</b>", cell_bold_style),
            Paragraph(
                job.reviewed_at.strftime("%Y-%m-%d %H:%M UTC") if job.reviewed_at else "—",
                cell_style,
            ),
        ],
    ]
    meta_table = Table(
        meta_rows,
        colWidths=[
            usable_width * 0.21,
            usable_width * 0.29,
            usable_width * 0.20,
            usable_width * 0.30,
        ],
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#faf9f6")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#faf9f6")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e3dc")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # -------------------------------------------------------------------------
    # 2. Analyzed Documents
    # -------------------------------------------------------------------------
    story.append(Paragraph("2. Analyzed Documents", section_style))
    doc_rows = [
        [
            Paragraph("Document Filename", header_cell_style),
            Paragraph("Type", header_cell_style),
            Paragraph("Pages", header_cell_style),
            Paragraph("Extractor", header_cell_style),
            Paragraph("Fields", header_cell_style),
        ]
    ]
    for d in documents:
        syn_tag = " (Synthetic)" if d.is_synthetic else ""
        doc_rows.append(
            [
                Paragraph(_wrap_tokens(f"{d.filename}{syn_tag}"), cell_style),
                Paragraph(_esc(d.doc_type.replace("_", " ").title()), cell_style),
                Paragraph(str(d.page_count), cell_style),
                Paragraph(_wrap_tokens(d.extraction_method), cell_style),
                Paragraph(str(len(d.extracted_fields)), cell_style),
            ]
        )
    doc_table = Table(
        doc_rows,
        colWidths=[
            usable_width * 0.40,
            usable_width * 0.18,
            usable_width * 0.10,
            usable_width * 0.22,
            usable_width * 0.10,
        ],
        repeatRows=1,
    )
    doc_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1d4ed8")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#faf9f6")]),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e3dc")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(doc_table)
    story.append(Spacer(1, 10))

    # -------------------------------------------------------------------------
    # 3. Extracted Structured Fields & Page Traceability
    # -------------------------------------------------------------------------
    story.append(Paragraph("3. Extracted Fields & Source Traceability", section_style))
    field_rows = [
        [
            Paragraph("Document", header_cell_style),
            Paragraph("Field", header_cell_style),
            Paragraph("Extracted Value", header_cell_style),
            Paragraph("Page", header_cell_style),
            Paragraph("Evidence Snippet", header_cell_style),
        ]
    ]
    has_fields = False
    for d in documents:
        for fld in d.extracted_fields:
            has_fields = True
            field_rows.append(
                [
                    Paragraph(_wrap_tokens(d.filename), cell_muted_style),
                    Paragraph(_esc(fld.field_name.replace("_", " ").title()), cell_bold_style),
                    Paragraph(_esc(fld.field_value), cell_style),
                    Paragraph(f"p.{fld.source_page}", cell_style),
                    Paragraph(_esc(fld.evidence_snippet), cell_muted_style),
                ]
            )

    if not has_fields:
        story.append(Paragraph("No structured fields matched deterministic extraction rules.", body_style))
    else:
        field_table = Table(
            field_rows,
            colWidths=[
                usable_width * 0.23,
                usable_width * 0.16,
                usable_width * 0.20,
                usable_width * 0.08,
                usable_width * 0.33,
            ],
            repeatRows=1,
        )
        field_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#18181b")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#faf9f6")]),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e3dc")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(field_table)
    story.append(Spacer(1, 10))

    # -------------------------------------------------------------------------
    # 4. Verification Findings & Explanations
    # -------------------------------------------------------------------------
    story.append(Paragraph("4. Verification Findings & Recommendations", section_style))
    if not findings:
        story.append(
            Paragraph(
                "All deterministic consistency checks passed with zero discrepancies detected.",
                body_style,
            )
        )
    else:
        for idx, f in enumerate(findings, start=1):
            sev_color = (
                "#dc2626"
                if f.severity in ("critical", "high")
                else "#d97706"
                if f.severity == "medium"
                else "#1d4ed8"
            )
            origin_label = "Adaption AI" if f.source_origin == "adaption_ai" else "Deterministic Rule"
            detail_parts = [
                f"<b>{idx}. {_esc(f.title)}</b>",
                f"<font color='{sev_color}'><b>{_esc(f.severity.upper())}</b></font>  ·  "
                f"Origin: {_esc(origin_label)}  ·  "
                f"Source: {_wrap_tokens(f.document_name or 'Cross-Document')} (Page {f.page_number})",
                _esc(f.description),
            ]
            if f.explanation:
                detail_parts.append(f"<b>Explanation:</b> {_esc(f.explanation)}")
            if f.expected_value or f.actual_value:
                detail_parts.append(
                    f"<b>Expected:</b> {_esc(f.expected_value)}  |  "
                    f"<b>Actual:</b> {_esc(f.actual_value)}"
                )
            if f.evidence_quote:
                detail_parts.append(f"<b>Evidence Quote:</b> <i>{_esc(f.evidence_quote)}</i>")
            if f.recommendation:
                detail_parts.append(
                    f"<font color='#1d4ed8'><b>Recommended Action:</b> {_esc(f.recommendation)}</font>"
                )

            card_table = Table(
                [[Paragraph("<br/>".join(detail_parts), cell_style)]],
                colWidths=[usable_width],
            )
            card_table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#faf9f6")),
                        ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#d4d4d8")),
                        ("TOPPADDING", (0, 0), (-1, -1), 8),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                        ("LEFTPADDING", (0, 0), (-1, -1), 10),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ]
                )
            )
            story.append(KeepTogether([card_table, Spacer(1, 8)]))

    # -------------------------------------------------------------------------
    # 5. Human Review Sign-Off
    # -------------------------------------------------------------------------
    story.append(Paragraph("5. Human Review Disposition", section_style))
    review_table = Table(
        [
            [
                Paragraph("<b>Disposition</b>", cell_bold_style),
                Paragraph(_esc(job.review_status.replace("_", " ").title()), cell_style),
                Paragraph("<b>Reviewer</b>", cell_bold_style),
                Paragraph(_esc(job.reviewed_by or "Pending Review"), cell_style),
            ],
            [
                Paragraph("<b>Reviewer Notes</b>", cell_bold_style),
                Paragraph(
                    _esc(job.review_notes or "No manual reviewer notes recorded yet."),
                    cell_style,
                ),
                "",
                "",
            ],
        ],
        colWidths=[
            usable_width * 0.18,
            usable_width * 0.32,
            usable_width * 0.16,
            usable_width * 0.34,
        ],
    )
    review_table.setStyle(
        TableStyle(
            [
                ("SPAN", (1, 1), (3, 1)),
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#faf9f6")),
                ("BACKGROUND", (2, 0), (2, 0), colors.HexColor("#faf9f6")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e3dc")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(review_table)

    def _on_page(canvas: Any, doc_obj: Any) -> None:
        _draw_page_chrome(canvas, doc_obj, job.id)

    doc.build(story, onFirstPage=_on_page, onLaterPages=_on_page)
    return output_path
