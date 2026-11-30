import json
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import Document, ExtractedField, Finding, Report, VerificationJob
from app.services.adaption_service import analyze_anomalies_with_adaption
from app.services.report_service import generate_verification_pdf


def _parse_date(date_str: Optional[str]) -> Optional[datetime]:
    if not date_str:
        return None
    cleaned = date_str.strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%b %d, %Y", "%B %d, %Y"):
        try:
            return datetime.strptime(cleaned, fmt)
        except ValueError:
            continue
    return None


def _parse_float(val: Optional[str]) -> Optional[float]:
    if not val:
        return None
    cleaned = re.sub(r"[^\d.]", "", str(val))
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def _field_map(doc: Document) -> Dict[str, ExtractedField]:
    mapping: Dict[str, ExtractedField] = {}
    for f in doc.extracted_fields:
        if f.field_name not in mapping:
            mapping[f.field_name] = f
    return mapping


def _format_inr(amount: float) -> str:
    return f"Rs. {amount:,.2f}"


def execute_verification_pipeline(
    db: Session,
    user_id: int,
    title: str,
    documents: List[Document],
    mode: str = "cross_document",
) -> VerificationJob:
    """
    Executes the 4 independent verification stages:
      STAGE 1: Document Understanding
      STAGE 2: Consistency Validation (deterministic rules)
      STAGE 3: Anomaly Analysis (Adaption AI inference when configured + deterministic fallback)
      STAGE 4: Report Generation (verdict, recommendations, ReportLab PDF)
    """
    if not documents:
        raise ValueError("At least one document is required for verification.")

    job = VerificationJob(
        user_id=user_id,
        title=title,
        mode=mode,
        status="running",
        overall_verdict="PENDING",
        risk_level="low",
        document_ids_json=json.dumps([d.id for d in documents]),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    findings: List[Finding] = []

    # =========================================================================
    # STAGE 1: Document Understanding & Missing Information Detection
    # =========================================================================
    total_fields = 0
    missing_summary: List[Dict[str, Any]] = []
    doc_summaries: List[Dict[str, Any]] = []

    mandatory_by_type = {
        "invoice": ["document_number", "vendor_name", "issue_date", "total_amount", "tax_id"],
        "purchase_order": ["document_number", "vendor_name", "issue_date", "total_amount"],
        "contract": ["document_number", "vendor_name", "issue_date"],
        "receipt": ["vendor_name", "issue_date", "total_amount"],
        "delivery_note": ["document_number", "issue_date"],
    }

    for doc in documents:
        fmap = _field_map(doc)
        total_fields += len(doc.extracted_fields)
        required = mandatory_by_type.get(doc.doc_type, ["vendor_name", "issue_date", "total_amount"])
        missing = [req for req in required if req not in fmap]

        if missing:
            missing_summary.append({"document_name": doc.filename, "missing": missing, "page": 1})
            findings.append(
                Finding(
                    job_id=job.id,
                    category="missing_field",
                    severity="medium",
                    source_origin="deterministic_rule",
                    title=f"Missing mandatory fields in {doc.filename}",
                    description=f"Expected compliance fields not detected: {', '.join(missing)}.",
                    explanation="Automated extraction inspected all pages and did not fabricate missing compliance attributes.",
                    recommendation=f"Inspect {doc.filename} manually and supply missing {', '.join(missing)} before ledger approval.",
                    document_id=doc.id,
                    document_name=doc.filename,
                    page_number=1,
                    evidence_quote="Fields absent across extracted text.",
                    expected_value=", ".join(required),
                    actual_value=f"Missing: {', '.join(missing)}",
                )
            )

        doc_summaries.append(
            {
                "document_id": doc.id,
                "filename": doc.filename,
                "doc_type": doc.doc_type,
                "page_count": doc.page_count,
                "fields": {
                    k: {"value": v.field_value, "page": v.source_page}
                    for k, v in fmap.items()
                },
            }
        )

    # =========================================================================
    # STAGE 2: Consistency Validation (Deterministic Checks)
    # =========================================================================
    checks_run = 0
    amount_variance_info: Optional[Dict[str, str]] = None

    # 2A. Intra-document arithmetic & date checks
    for doc in documents:
        fmap = _field_map(doc)
        subtotal_f = fmap.get("subtotal")
        tax_f = fmap.get("tax_amount")
        total_f = fmap.get("total_amount")

        if subtotal_f and total_f:
            checks_run += 1
            sub_v = _parse_float(subtotal_f.normalized_value) or 0.0
            tax_v = _parse_float(tax_f.normalized_value) if tax_f else 0.0
            tot_v = _parse_float(total_f.normalized_value) or 0.0
            expected_tot = sub_v + (tax_v or 0.0)
            if abs(expected_tot - tot_v) > 1.0:
                findings.append(
                    Finding(
                        job_id=job.id,
                        category="arithmetic_error",
                        severity="high",
                        source_origin="deterministic_rule",
                        title=f"Arithmetic mismatch inside {doc.filename}",
                        description=(
                            f"Subtotal ({_format_inr(sub_v)}) + Tax ({_format_inr(tax_v or 0.0)}) = "
                            f"{_format_inr(expected_tot)}, but stated Total is {_format_inr(tot_v)}."
                        ),
                        explanation="Line-level subtotal plus declared tax does not equal stated grand total.",
                        recommendation="Verify line-item addition and tax calculation with issuer.",
                        document_id=doc.id,
                        document_name=doc.filename,
                        page_number=total_f.source_page,
                        evidence_quote=total_f.evidence_snippet,
                        expected_value=_format_inr(expected_tot),
                        actual_value=_format_inr(tot_v),
                    )
                )

        issue_f = fmap.get("issue_date")
        due_f = fmap.get("due_date")
        if issue_f and due_f:
            checks_run += 1
            d_issue = _parse_date(issue_f.field_value)
            d_due = _parse_date(due_f.field_value)
            if d_issue and d_due and d_due < d_issue:
                findings.append(
                    Finding(
                        job_id=job.id,
                        category="date_inconsistency",
                        severity="high",
                        source_origin="deterministic_rule",
                        title=f"Due date precedes issue date in {doc.filename}",
                        description=f"Due Date ({due_f.field_value}) is earlier than Issue Date ({issue_f.field_value}).",
                        explanation="Chronological inversion between document issue date and payment/delivery due date.",
                        recommendation="Confirm valid billing and payment terms before scheduling payment.",
                        document_id=doc.id,
                        document_name=doc.filename,
                        page_number=due_f.source_page,
                        evidence_quote=due_f.evidence_snippet,
                        expected_value=f">= {issue_f.field_value}",
                        actual_value=due_f.field_value,
                    )
                )

    # 2B. Cross-document comparison (e.g., Purchase Order vs Invoice / Contract / Receipt)
    if len(documents) >= 2:
        pos = [d for d in documents if d.doc_type == "purchase_order"]
        invoices = [d for d in documents if d.doc_type == "invoice"]

        # Pair primary baseline & target documents
        pairs: List[Tuple[Document, Document]] = []
        if pos and invoices:
            for inv in invoices:
                pairs.append((pos[0], inv))
        else:
            for i in range(1, len(documents)):
                pairs.append((documents[0], documents[i]))

        for base_doc, target_doc in pairs:
            base_map = _field_map(base_doc)
            target_map = _field_map(target_doc)

            # Amount comparison
            b_tot = base_map.get("total_amount")
            t_tot = target_map.get("total_amount")
            if b_tot and t_tot:
                checks_run += 1
                b_val = _parse_float(b_tot.normalized_value)
                t_val = _parse_float(t_tot.normalized_value)
                b_curr = base_map.get("currency").field_value if base_map.get("currency") else "INR"
                t_curr = target_map.get("currency").field_value if target_map.get("currency") else "INR"

                if b_curr != t_curr:
                    findings.append(
                        Finding(
                            job_id=job.id,
                            category="amount_mismatch",
                            severity="critical",
                            source_origin="deterministic_rule",
                            title="Cross-document currency mismatch",
                            description=f"{base_doc.filename} uses {b_curr}, while {target_doc.filename} bills in {t_curr}.",
                            explanation="Comparing figures across mismatched currencies creates financial exposure.",
                            recommendation="Confirm governing contract currency and exchange rate before payment.",
                            document_id=target_doc.id,
                            document_name=target_doc.filename,
                            page_number=t_tot.source_page,
                            evidence_quote=t_tot.evidence_snippet,
                            expected_value=f"{b_curr} ({b_tot.field_value})",
                            actual_value=f"{t_curr} ({t_tot.field_value})",
                        )
                    )
                elif b_val is not None and t_val is not None and abs(b_val - t_val) > 0.01:
                    diff = t_val - b_val
                    pct = (diff / b_val * 100.0) if b_val else 0.0
                    sign = "+" if diff > 0 else ""
                    amount_variance_info = {
                        "expected": _format_inr(b_val) if b_curr == "INR" else f"{b_curr} {b_val:,.2f}",
                        "actual": _format_inr(t_val) if t_curr == "INR" else f"{t_curr} {t_val:,.2f}",
                        "difference": f"{sign}{_format_inr(diff)}" if b_curr == "INR" else f"{sign}{b_curr} {diff:,.2f}",
                        "percent_diff": f"{sign}{pct:.2f}%",
                    }
                    findings.append(
                        Finding(
                            job_id=job.id,
                            category="amount_mismatch",
                            severity="high",
                            source_origin="deterministic_rule",
                            title=f"Amount discrepancy: {target_doc.filename} vs {base_doc.filename}",
                            description=(
                                f"{target_doc.filename} states {amount_variance_info['actual']}, which differs from "
                                f"{base_doc.filename} ({amount_variance_info['expected']}) by "
                                f"{amount_variance_info['difference']} ({amount_variance_info['percent_diff']})."
                            ),
                            explanation=(
                                "Deterministic total comparison identified a billing variance exceeding the "
                                "approved purchase order / baseline cap. Inspect line items on the cited page for unauthorized surcharges."
                            ),
                            recommendation="Hold disbursement and route to Procurement Lead for variance approval or vendor credit note.",
                            document_id=target_doc.id,
                            document_name=target_doc.filename,
                            page_number=t_tot.source_page,
                            evidence_quote=f"{t_tot.evidence_snippet} | Baseline ({base_doc.filename} p.{b_tot.source_page}): {b_tot.evidence_snippet}",
                            expected_value=amount_variance_info["expected"],
                            actual_value=amount_variance_info["actual"],
                        )
                    )

            # Vendor comparison
            b_ven = base_map.get("vendor_name")
            t_ven = target_map.get("vendor_name")
            if b_ven and t_ven:
                checks_run += 1
                if b_ven.normalized_value != t_ven.normalized_value and (
                    b_ven.normalized_value not in t_ven.normalized_value
                    and t_ven.normalized_value not in b_ven.normalized_value
                ):
                    findings.append(
                        Finding(
                            job_id=job.id,
                            category="vendor_mismatch",
                            severity="critical",
                            source_origin="deterministic_rule",
                            title="Vendor entity mismatch across documents",
                            description=f"{base_doc.filename} names '{b_ven.field_value}', while {target_doc.filename} names '{t_ven.field_value}'.",
                            explanation="Billing legal entity differs from approved procurement counterparty.",
                            recommendation="Escalate to Vendor Master Governance for entity and bank account verification.",
                            document_id=target_doc.id,
                            document_name=target_doc.filename,
                            page_number=t_ven.source_page,
                            evidence_quote=t_ven.evidence_snippet,
                            expected_value=b_ven.field_value,
                            actual_value=t_ven.field_value,
                        )
                    )

            # Tax ID / GSTIN comparison
            b_tax_id = base_map.get("tax_id")
            t_tax_id = target_map.get("tax_id")
            if b_tax_id and t_tax_id:
                checks_run += 1
                if b_tax_id.normalized_value != t_tax_id.normalized_value:
                    findings.append(
                        Finding(
                            job_id=job.id,
                            category="vendor_mismatch",
                            severity="high",
                            source_origin="deterministic_rule",
                            title="Tax Registration / GSTIN mismatch",
                            description=f"{base_doc.filename} lists {b_tax_id.field_value} while {target_doc.filename} lists {t_tax_id.field_value}.",
                            explanation="Tax identifier mismatch can invalidate input tax credit compliance.",
                            recommendation="Verify vendor branch registration before posting tax invoice.",
                            document_id=target_doc.id,
                            document_name=target_doc.filename,
                            page_number=t_tax_id.source_page,
                            evidence_quote=t_tax_id.evidence_snippet,
                            expected_value=b_tax_id.field_value,
                            actual_value=t_tax_id.field_value,
                        )
                    )

            # Cross-document chronological check (Invoice date should not precede PO date)
            b_date = base_map.get("issue_date")
            t_date = target_map.get("issue_date")
            if base_doc.doc_type == "purchase_order" and target_doc.doc_type == "invoice" and b_date and t_date:
                checks_run += 1
                bd = _parse_date(b_date.field_value)
                td = _parse_date(t_date.field_value)
                if bd and td and td < bd:
                    findings.append(
                        Finding(
                            job_id=job.id,
                            category="date_inconsistency",
                            severity="high",
                            source_origin="deterministic_rule",
                            title="Invoice issue date precedes Purchase Order date",
                            description=f"Invoice {target_doc.filename} is dated {t_date.field_value}, before PO {base_doc.filename} ({b_date.field_value}).",
                            explanation="Invoices issued prior to formal purchase order authorization indicate retroactive PO creation or mislinked documents.",
                            recommendation="Require written justification from Procurement Approver.",
                            document_id=target_doc.id,
                            document_name=target_doc.filename,
                            page_number=t_date.source_page,
                            evidence_quote=t_date.evidence_snippet,
                            expected_value=f">= {b_date.field_value}",
                            actual_value=t_date.field_value,
                        )
                    )

    # =========================================================================
    # STAGE 3: Anomaly Analysis (Adaption AI Inference when configured)
    # =========================================================================
    evidence_bundle = {
        "job_title": title,
        "mode": mode,
        "documents": doc_summaries,
        "deterministic_findings": [
            {
                "category": f.category,
                "severity": f.severity,
                "title": f.title,
                "description": f.description,
                "document": f.document_name,
                "page": f.page_number,
                "expected": f.expected_value,
                "actual": f.actual_value,
            }
            for f in findings
        ],
    }

    adaption_used, adaption_text, adaption_model, adaption_err = analyze_anomalies_with_adaption(evidence_bundle)

    if adaption_used and adaption_text:
        findings.append(
            Finding(
                job_id=job.id,
                category="anomaly",
                severity="info" if len(findings) == 0 else "medium",
                source_origin="adaption_ai",
                title="Adaption AI Anomaly Synthesis",
                description=adaption_text,
                explanation=f"Generated via official Adaption Responses API ({adaption_model}) strictly from extracted Stage 1 & Stage 2 evidence.",
                recommendation="Review alongside deterministic checks prior to sign-off.",
                document_id=documents[0].id,
                document_name=documents[0].filename,
                page_number=1,
                evidence_quote="Synthesized from verified Stage 1/2 evidence payload.",
            )
        )

    # Save findings
    for f in findings:
        db.add(f)
    db.flush()

    # =========================================================================
    # STAGE 4: Verdict, Recommendations & Report Generation
    # =========================================================================
    det_findings = [f for f in findings if f.source_origin == "deterministic_rule"]
    severities = {f.severity for f in det_findings}

    if "critical" in severities:
        overall_verdict = "CRITICAL"
        risk_level = "critical"
    elif "high" in severities:
        overall_verdict = "DISCREPANCY"
        risk_level = "high"
    elif "medium" in severities or "low" in severities:
        overall_verdict = "FLAGGED"
        risk_level = "medium"
    else:
        overall_verdict = "PASS"
        risk_level = "low"

    recommendations = list(
        dict.fromkeys(f.recommendation for f in det_findings if f.recommendation)
    )
    if not recommendations:
        recommendations = ["All deterministic consistency checks passed. Eligible for standard approval."]

    if det_findings:
        summary_text = (
            f"Completed 4-stage verification across {len(documents)} document(s). "
            f"Detected {len(det_findings)} deterministic issue(s) with verdict {overall_verdict}. "
            f"{det_findings[0].description}"
        )
    else:
        summary_text = (
            f"Completed 4-stage verification across {len(documents)} document(s). "
            "All extracted amounts, vendor records, and dates are consistent."
        )

    stage_outputs = {
        "stage_1_understanding": {
            "documents_analyzed": len(documents),
            "fields_extracted": total_fields,
            "missing_fields": missing_summary,
            "adaption_augmentation": None,
        },
        "stage_2_consistency": {
            "deterministic_checks_run": checks_run,
            "discrepancies_found": len(det_findings),
            "amount_variance": amount_variance_info,
        },
        "stage_3_anomaly_analysis": {
            "adaption_inference_executed": adaption_used,
            "adaption_model": adaption_model if adaption_used else None,
            "adaption_error": adaption_err,
            "analysis_summary": (
                adaption_text
                if adaption_used and adaption_text
                else (
                    det_findings[0].explanation
                    if det_findings
                    else "No anomalous billing or chronological patterns observed."
                )
            ),
        },
        "stage_4_report_generation": {
            "verdict": overall_verdict,
            "risk_level": risk_level,
            "recommendations": recommendations,
            "report_id": None,
        },
    }

    job.status = "completed"
    job.overall_verdict = overall_verdict
    job.risk_level = risk_level
    job.summary = summary_text
    job.adaption_used = adaption_used
    job.adaption_model = adaption_model if adaption_used else None
    job.completed_at = datetime.now(timezone.utc)
    job.stage_outputs_json = json.dumps(stage_outputs)

    # Update document statuses
    for doc in documents:
        doc.status = "verified"

    db.commit()
    db.refresh(job)

    # Generate PDF report
    all_findings = db.query(Finding).filter(Finding.job_id == job.id).order_by(Finding.id.asc()).all()
    pdf_path = generate_verification_pdf(job, documents, all_findings)
    report = Report(
        job_id=job.id,
        user_id=user_id,
        filename=pdf_path.name,
        file_path=str(pdf_path),
    )
    db.add(report)
    db.flush()

    stage_outputs["stage_4_report_generation"]["report_id"] = report.id
    job.stage_outputs_json = json.dumps(stage_outputs)
    db.commit()
    db.refresh(job)
    return job
