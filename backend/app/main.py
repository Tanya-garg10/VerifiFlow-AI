import json
import os
import secrets
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.config import (
    ALLOWED_EXTENSIONS,
    MAX_UPLOAD_BYTES,
    REPORTS_DIR,
    UPLOAD_DIR,
)
from app.database import Base, engine, get_db
from app.models import (
    AdaptionDatasetJob,
    Document,
    ExtractedField,
    Finding,
    Report,
    User,
    VerificationJob,
)
from app.schemas import (
    AdaptionOptimizeRequest,
    LoginRequest,
    RegisterRequest,
    ReviewUpdateRequest,
    RunVerificationRequest,
)
from app.services.adaption_service import (
    get_sdk_overview_meta,
    run_adaptive_data_pipeline,
    sync_dataset_status,
)
from app.services.extraction_service import (
    detect_document_type,
    extract_document_text,
    extract_structured_fields,
)
from app.services.report_service import generate_verification_pdf
from app.services.sample_data_service import ensure_synthetic_demo_pdfs
from app.services.verification_pipeline import execute_verification_pipeline

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="VerifiFlow AI API",
    version="1.0.0",
    description="Document intelligence, cross-document verification, and Adaption AI integration.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def _serialize_user(user: User) -> Dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _serialize_document(doc: Document) -> Dict[str, Any]:
    try:
        pages = json.loads(doc.pages_json or "[]")
    except Exception:
        pages = []
    return {
        "id": doc.id,
        "user_id": doc.user_id,
        "filename": doc.filename,
        "mime_type": doc.mime_type,
        "file_size": doc.file_size,
        "doc_type": doc.doc_type,
        "is_synthetic": doc.is_synthetic,
        "page_count": doc.page_count,
        "extraction_method": doc.extraction_method,
        "raw_text": doc.raw_text,
        "pages": pages,
        "status": doc.status,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
        "extracted_fields": [
            {
                "id": f.id,
                "document_id": f.document_id,
                "field_name": f.field_name,
                "field_value": f.field_value,
                "normalized_value": f.normalized_value,
                "confidence": f.confidence,
                "source_page": f.source_page,
                "evidence_snippet": f.evidence_snippet,
            }
            for f in doc.extracted_fields
        ],
    }


def _serialize_finding(f: Finding) -> Dict[str, Any]:
    return {
        "id": f.id,
        "job_id": f.job_id,
        "category": f.category,
        "severity": f.severity,
        "source_origin": f.source_origin,
        "title": f.title,
        "description": f.description,
        "explanation": f.explanation,
        "recommendation": f.recommendation,
        "document_id": f.document_id,
        "document_name": f.document_name,
        "page_number": f.page_number,
        "evidence_quote": f.evidence_quote,
        "expected_value": f.expected_value,
        "actual_value": f.actual_value,
        "created_at": f.created_at.isoformat() if f.created_at else None,
    }


def _serialize_job(job: VerificationJob, db: Session) -> Dict[str, Any]:
    try:
        doc_ids = json.loads(job.document_ids_json or "[]")
    except Exception:
        doc_ids = []
    try:
        stage_outputs = json.loads(job.stage_outputs_json or "{}")
    except Exception:
        stage_outputs = {}

    docs = (
        db.query(Document)
        .filter(Document.id.in_(doc_ids), Document.user_id == job.user_id)
        .all()
        if doc_ids
        else []
    )
    latest_report = (
        db.query(Report)
        .filter(Report.job_id == job.id, Report.user_id == job.user_id)
        .order_by(Report.id.desc())
        .first()
    )

    return {
        "id": job.id,
        "user_id": job.user_id,
        "title": job.title,
        "mode": job.mode,
        "status": job.status,
        "overall_verdict": job.overall_verdict,
        "risk_level": job.risk_level,
        "summary": job.summary,
        "document_ids": doc_ids,
        "documents": [_serialize_document(d) for d in docs],
        "stage_outputs": stage_outputs,
        "adaption_used": job.adaption_used,
        "adaption_model": job.adaption_model,
        "review_status": job.review_status,
        "review_notes": job.review_notes,
        "reviewed_by": job.reviewed_by,
        "reviewed_at": job.reviewed_at.isoformat() if job.reviewed_at else None,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "completed_at": job.completed_at.isoformat() if job.completed_at else None,
        "findings": [_serialize_finding(f) for f in job.findings],
        "report_id": latest_report.id if latest_report else None,
    }


def _serialize_adaption_job(rec: AdaptionDatasetJob) -> Dict[str, Any]:
    def _loads(raw: Optional[str], default: Any):
        if not raw:
            return default
        try:
            return json.loads(raw)
        except Exception:
            return default

    return {
        "id": rec.id,
        "dataset_id": rec.dataset_id,
        "dataset_name": rec.dataset_name,
        "ingestion_status": rec.ingestion_status,
        "processing_status": rec.processing_status,
        "row_count": rec.row_count,
        "column_mapping": _loads(rec.column_mapping_json, {}),
        "job_specification": _loads(rec.job_specification_json, {}),
        "estimated_minutes": rec.estimated_minutes,
        "estimated_credits": rec.estimated_credits,
        "evaluation_summary": _loads(rec.evaluation_summary_json, None),
        "error_message": rec.error_message,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
        "updated_at": rec.updated_at.isoformat() if rec.updated_at else None,
        "completed_at": rec.completed_at.isoformat() if rec.completed_at else None,
    }


def _ingest_file_into_document(
    db: Session,
    user_id: int,
    original_filename: str,
    stored_path: Path,
    mime_type: str,
    file_size: int,
    is_synthetic: bool = False,
) -> Document:
    extraction = extract_document_text(stored_path, mime_type)
    doc_type = detect_document_type(extraction["raw_text"], original_filename)
    fields = extract_structured_fields(extraction["pages"], doc_type)

    doc = Document(
        user_id=user_id,
        filename=original_filename,
        stored_path=str(stored_path),
        mime_type=mime_type,
        file_size=file_size,
        doc_type=doc_type,
        is_synthetic=is_synthetic,
        page_count=extraction["page_count"],
        extraction_method=extraction["extraction_method"],
        raw_text=extraction["raw_text"],
        pages_json=json.dumps(extraction["pages"]),
        status="extracted",
    )
    db.add(doc)
    db.flush()

    for f in fields:
        db.add(
            ExtractedField(
                document_id=doc.id,
                field_name=f["field_name"],
                field_value=f["field_value"],
                normalized_value=f["normalized_value"],
                confidence=f["confidence"],
                source_page=f["source_page"],
                evidence_snippet=f["evidence_snippet"],
            )
        )
    db.commit()
    db.refresh(doc)
    return doc


def _run_synthetic_demo_for_user(db: Session, user: User) -> Dict[str, Any]:
    sample_files = ensure_synthetic_demo_pdfs()
    created_docs: List[Document] = []

    for src_path, mime_type in sample_files:
        safe_name = f"{uuid.uuid4().hex}_{src_path.name}"
        dest_path = (UPLOAD_DIR / safe_name).resolve()
        if not dest_path.is_relative_to(UPLOAD_DIR.resolve()):
            raise HTTPException(status_code=400, detail="Invalid upload path.")
        shutil.copyfile(src_path, dest_path)
        doc = _ingest_file_into_document(
            db=db,
            user_id=user.id,
            original_filename=src_path.name,
            stored_path=dest_path,
            mime_type=mime_type,
            file_size=dest_path.stat().st_size,
            is_synthetic=True,
        )
        created_docs.append(doc)

    job = execute_verification_pipeline(
        db=db,
        user_id=user.id,
        title="SYNTHETIC DEMO: PO-2026-882 (Rs. 40,000) vs INV-2026-104 (Rs. 45,000)",
        documents=created_docs,
        mode="cross_document",
    )
    return {
        "documents": [_serialize_document(d) for d in created_docs],
        "job": _serialize_job(job, db),
    }


# =============================================================================
# Health
# =============================================================================
@app.get("/api/health")
def health():
    meta = get_sdk_overview_meta()
    return {
        "status": "ok",
        "service": "VerifiFlow AI",
        "adaption_sdk": meta["sdk_version"],
        "adaption_configured": meta["api_key_configured"],
    }


# =============================================================================
# Auth Routes
# =============================================================================
@app.post("/api/auth/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        role=payload.role,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@app.post("/api/auth/demo")
def demo_login(db: Session = Depends(get_db)):
    demo_email = "demo.analyst@verififlow.ai"
    user = db.query(User).filter(User.email == demo_email).first()
    if not user:
        user = User(
            email=demo_email,
            full_name="Ananya Sharma",
            role="reviewer",
            password_hash=hash_password(secrets.token_urlsafe(24)),
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    # Seed synthetic demo scenario if demo user has no jobs yet
    existing_jobs = db.query(VerificationJob).filter(VerificationJob.user_id == user.id).count()
    if existing_jobs == 0:
        _run_synthetic_demo_for_user(db, user)

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@app.get("/api/auth/me")
def me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


# =============================================================================
# Dashboard Statistics
# =============================================================================
@app.get("/api/dashboard/stats")
def dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = db.query(Document).filter(Document.user_id == current_user.id).all()
    jobs = (
        db.query(VerificationJob)
        .filter(VerificationJob.user_id == current_user.id)
        .order_by(VerificationJob.created_at.desc())
        .all()
    )

    total_jobs = len(jobs)
    pass_jobs = sum(1 for j in jobs if j.overall_verdict == "PASS")
    discrepancy_jobs = sum(
        1 for j in jobs if j.overall_verdict in ("DISCREPANCY", "CRITICAL", "FLAGGED")
    )
    pending_reviews = sum(1 for j in jobs if j.review_status == "pending_review")
    pass_rate = round((pass_jobs / total_jobs) * 100.0, 1) if total_jobs else 0.0

    # Findings breakdown across user's jobs
    job_ids = [j.id for j in jobs]
    findings = (
        db.query(Finding)
        .filter(Finding.job_id.in_(job_ids), Finding.source_origin == "deterministic_rule")
        .all()
        if job_ids
        else []
    )
    cat_counts: Dict[str, int] = {}
    for f in findings:
        cat_counts[f.category] = cat_counts.get(f.category, 0) + 1

    verdict_counts: Dict[str, int] = {}
    for j in jobs:
        verdict_counts[j.overall_verdict] = verdict_counts.get(j.overall_verdict, 0) + 1

    latest_adaption = (
        db.query(AdaptionDatasetJob)
        .order_by(AdaptionDatasetJob.id.desc())
        .first()
    )
    meta = get_sdk_overview_meta()

    return {
        "total_documents": len(docs),
        "total_verifications": total_jobs,
        "discrepancies_detected": discrepancy_jobs,
        "pending_reviews": pending_reviews,
        "pass_rate_percent": pass_rate,
        "adaption_connected": meta["api_key_configured"],
        "adaption_dataset_status": latest_adaption.processing_status if latest_adaption else "not_run",
        "recent_jobs": [_serialize_job(j, db) for j in jobs[:5]],
        "findings_by_category": [
            {"category": k.replace("_", " ").title(), "count": v}
            for k, v in cat_counts.items()
        ],
        "verdicts_breakdown": [
            {"verdict": k, "count": v} for k, v in verdict_counts.items()
        ],
    }


# =============================================================================
# Document Routes
# =============================================================================
@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    original_name = Path(file.filename or "document").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: PDF, PNG, JPG, JPEG, DOCX.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 20 MB upload limit.")

    safe_name = f"{uuid.uuid4().hex}_{original_name}"
    dest_path = (UPLOAD_DIR / safe_name).resolve()
    if not dest_path.is_relative_to(UPLOAD_DIR.resolve()):
        raise HTTPException(status_code=400, detail="Invalid file destination path.")

    dest_path.write_bytes(content)

    try:
        doc = _ingest_file_into_document(
            db=db,
            user_id=current_user.id,
            original_filename=original_name,
            stored_path=dest_path,
            mime_type=file.content_type or "application/octet-stream",
            file_size=len(content),
            is_synthetic=False,
        )
    except Exception as exc:
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=422, detail=f"Extraction failed: {exc}")

    return _serialize_document(doc)


@app.get("/api/documents")
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .all()
    )
    return [_serialize_document(d) for d in docs]


@app.get("/api/documents/{doc_id}")
def get_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return _serialize_document(doc)


@app.post("/api/documents/{doc_id}/extract")
def re_extract_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    stored = Path(doc.stored_path).resolve()
    if not stored.is_relative_to(UPLOAD_DIR.resolve()) or not stored.exists():
        raise HTTPException(status_code=404, detail="Stored document file missing on disk.")

    extraction = extract_document_text(stored, doc.mime_type)
    doc.doc_type = detect_document_type(extraction["raw_text"], doc.filename)
    doc.page_count = extraction["page_count"]
    doc.extraction_method = extraction["extraction_method"]
    doc.raw_text = extraction["raw_text"]
    doc.pages_json = json.dumps(extraction["pages"])
    doc.status = "extracted"

    db.query(ExtractedField).filter(ExtractedField.document_id == doc.id).delete()
    for f in extract_structured_fields(extraction["pages"], doc.doc_type):
        db.add(
            ExtractedField(
                document_id=doc.id,
                field_name=f["field_name"],
                field_value=f["field_value"],
                normalized_value=f["normalized_value"],
                confidence=f["confidence"],
                source_page=f["source_page"],
                evidence_snippet=f["evidence_snippet"],
            )
        )

    db.commit()
    db.refresh(doc)
    return _serialize_document(doc)


@app.delete("/api/documents/{doc_id}")
def delete_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    stored = Path(doc.stored_path).resolve()
    if stored.is_relative_to(UPLOAD_DIR.resolve()) and stored.exists():
        stored.unlink(missing_ok=True)

    db.delete(doc)
    db.commit()
    return {"deleted": True}


# =============================================================================
# Demo Route (Synthetic Rs. 45,000 Invoice vs Rs. 40,000 Purchase Order)
# =============================================================================
@app.post("/api/demo/run")
def run_demo_scenario(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _run_synthetic_demo_for_user(db, current_user)


# =============================================================================
# Verification & Comparison Routes
# =============================================================================
@app.post("/api/verifications/run")
def run_verification(
    payload: RunVerificationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(Document)
        .filter(Document.id.in_(payload.document_ids), Document.user_id == current_user.id)
        .all()
    )
    if len(docs) != len(set(payload.document_ids)):
        raise HTTPException(status_code=404, detail="One or more selected documents were not found.")

    if payload.mode == "cross_document" and len(docs) < 2:
        raise HTTPException(
            status_code=400,
            detail="Cross-document comparison requires at least 2 documents.",
        )

    job = execute_verification_pipeline(
        db=db,
        user_id=current_user.id,
        title=payload.title.strip(),
        documents=docs,
        mode=payload.mode,
    )
    return _serialize_job(job, db)


@app.get("/api/verifications")
def list_verifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    jobs = (
        db.query(VerificationJob)
        .filter(VerificationJob.user_id == current_user.id)
        .order_by(VerificationJob.created_at.desc())
        .all()
    )
    return [_serialize_job(j, db) for j in jobs]


@app.get("/api/verifications/{job_id}")
def get_verification(
    job_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(VerificationJob)
        .filter(VerificationJob.id == job_id, VerificationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Verification job not found.")
    return _serialize_job(job, db)


@app.patch("/api/verifications/{job_id}/review")
def update_human_review(
    job_id: int,
    payload: ReviewUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(VerificationJob)
        .filter(VerificationJob.id == job_id, VerificationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Verification job not found.")

    job.review_status = payload.review_status
    job.review_notes = payload.review_notes.strip()
    job.reviewed_by = f"{current_user.full_name} ({current_user.email})"
    job.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(job)
    return _serialize_job(job, db)


# =============================================================================
# Reports Routes
# =============================================================================
@app.get("/api/reports")
def list_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reports = (
        db.query(Report)
        .filter(Report.user_id == current_user.id)
        .order_by(Report.created_at.desc())
        .all()
    )
    result = []
    for r in reports:
        result.append(
            {
                "id": r.id,
                "job_id": r.job_id,
                "job_title": r.job.title if r.job else f"Job #{r.job_id}",
                "overall_verdict": r.job.overall_verdict if r.job else "UNKNOWN",
                "filename": r.filename,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return result


@app.get("/api/reports/{report_id}/download")
def download_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = (
        db.query(Report)
        .filter(Report.id == report_id, Report.user_id == current_user.id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")

    file_path = Path(report.file_path).resolve()
    if not file_path.is_relative_to(REPORTS_DIR.resolve()):
        raise HTTPException(status_code=404, detail="Invalid report file path.")

    # Regenerate using the latest report template and latest human review disposition
    if report.job:
        try:
            doc_ids = json.loads(report.job.document_ids_json or "[]")
        except Exception:
            doc_ids = []
        docs = (
            db.query(Document)
            .filter(Document.id.in_(doc_ids), Document.user_id == current_user.id)
            .all()
            if doc_ids
            else []
        )
        findings = (
            db.query(Finding)
            .filter(Finding.job_id == report.job.id)
            .order_by(Finding.id.asc())
            .all()
        )
        generate_verification_pdf(report.job, docs, findings, target_path=file_path)

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Report file missing on disk.")

    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=report.filename,
    )


# =============================================================================
# Adaption AI Routes
# =============================================================================
@app.get("/api/adaption/overview")
def adaption_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meta = get_sdk_overview_meta()
    history = (
        db.query(AdaptionDatasetJob)
        .order_by(AdaptionDatasetJob.created_at.desc())
        .limit(20)
        .all()
    )
    last_success = (
        db.query(AdaptionDatasetJob)
        .filter(AdaptionDatasetJob.processing_status == "succeeded")
        .order_by(AdaptionDatasetJob.completed_at.desc())
        .first()
    )
    return {
        **meta,
        "last_successful_operation": (
            last_success.completed_at.isoformat()
            if last_success and last_success.completed_at
            else None
        ),
        "latest_job": _serialize_adaption_job(history[0]) if history else None,
        "history": [_serialize_adaption_job(h) for h in history],
    }


@app.post("/api/adaption/optimize")
def adaption_optimize(
    payload: AdaptionOptimizeRequest = AdaptionOptimizeRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = run_adaptive_data_pipeline(
        db=db,
        user_id=current_user.id,
        max_rows=payload.max_rows,
        wait_for_completion=payload.wait_for_completion,
    )
    return _serialize_adaption_job(record)


@app.get("/api/adaption/status/{dataset_id}")
def adaption_status(
    dataset_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        record = sync_dataset_status(db=db, dataset_id=dataset_id)
        return _serialize_adaption_job(record)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Adaption status check failed: {exc}")
