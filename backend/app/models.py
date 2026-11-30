from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    role = Column(String(50), default="analyst", nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    documents = relationship("Document", back_populates="owner", cascade="all, delete-orphan")
    verification_jobs = relationship("VerificationJob", back_populates="owner", cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="owner", cascade="all, delete-orphan")


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(512), nullable=False)
    stored_path = Column(String(1024), nullable=False)
    mime_type = Column(String(128), nullable=False)
    file_size = Column(Integer, default=0, nullable=False)
    doc_type = Column(String(64), default="unknown", nullable=False)
    is_synthetic = Column(Boolean, default=False, nullable=False)
    page_count = Column(Integer, default=1, nullable=False)
    extraction_method = Column(String(64), default="pending", nullable=False)
    raw_text = Column(Text, default="", nullable=False)
    pages_json = Column(Text, default="[]", nullable=False)
    status = Column(String(64), default="uploaded", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner = relationship("User", back_populates="documents")
    extracted_fields = relationship("ExtractedField", back_populates="document", cascade="all, delete-orphan")


class ExtractedField(Base):
    __tablename__ = "extracted_fields"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    field_name = Column(String(128), nullable=False)
    field_value = Column(Text, nullable=False)
    normalized_value = Column(Text, default="", nullable=False)
    confidence = Column(Float, default=0.95, nullable=False)
    source_page = Column(Integer, default=1, nullable=False)
    evidence_snippet = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    document = relationship("Document", back_populates="extracted_fields")


class VerificationJob(Base):
    __tablename__ = "verification_jobs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    mode = Column(String(64), default="cross_document", nullable=False)
    status = Column(String(64), default="pending", nullable=False)
    overall_verdict = Column(String(64), default="PENDING", nullable=False)
    risk_level = Column(String(32), default="low", nullable=False)
    summary = Column(Text, default="", nullable=False)
    document_ids_json = Column(Text, default="[]", nullable=False)
    stage_outputs_json = Column(Text, default="{}", nullable=False)
    adaption_used = Column(Boolean, default=False, nullable=False)
    adaption_model = Column(String(128), nullable=True)
    review_status = Column(String(64), default="pending_review", nullable=False)
    review_notes = Column(Text, default="", nullable=False)
    reviewed_by = Column(String(255), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    owner = relationship("User", back_populates="verification_jobs")
    findings = relationship("Finding", back_populates="job", cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="job", cascade="all, delete-orphan")


class Finding(Base):
    __tablename__ = "findings"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("verification_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(64), nullable=False)
    severity = Column(String(32), nullable=False)
    source_origin = Column(String(64), default="deterministic_rule", nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    explanation = Column(Text, default="", nullable=False)
    recommendation = Column(Text, default="", nullable=False)
    document_id = Column(Integer, nullable=True)
    document_name = Column(String(512), default="", nullable=False)
    page_number = Column(Integer, default=1, nullable=False)
    evidence_quote = Column(Text, default="", nullable=False)
    expected_value = Column(String(255), nullable=True)
    actual_value = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    job = relationship("VerificationJob", back_populates="findings")


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("verification_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(512), nullable=False)
    file_path = Column(String(1024), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    job = relationship("VerificationJob", back_populates="reports")
    owner = relationship("User", back_populates="reports")


class AdaptionDatasetJob(Base):
    __tablename__ = "adaption_dataset_jobs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    dataset_id = Column(String(255), nullable=True, index=True)
    dataset_name = Column(String(255), default="verification_training_data.csv", nullable=False)
    csv_path = Column(String(1024), nullable=False)
    ingestion_status = Column(String(64), default="not_started", nullable=False)
    processing_status = Column(String(64), default="not_started", nullable=False)
    row_count = Column(Integer, nullable=True)
    column_mapping_json = Column(Text, default="{}", nullable=False)
    job_specification_json = Column(Text, default="{}", nullable=False)
    estimated_minutes = Column(Float, nullable=True)
    estimated_credits = Column(Float, nullable=True)
    evaluation_summary_json = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    raw_response_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
