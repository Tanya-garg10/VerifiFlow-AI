from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    role: Literal["analyst", "reviewer", "admin"] = "analyst"


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ExtractedFieldResponse(BaseModel):
    id: int
    document_id: int
    field_name: str
    field_value: str
    normalized_value: str
    confidence: float
    source_page: int
    evidence_snippet: str


class DocumentResponse(BaseModel):
    id: int
    user_id: int
    filename: str
    mime_type: str
    file_size: int
    doc_type: str
    is_synthetic: bool
    page_count: int
    extraction_method: str
    raw_text: str
    pages: List[Dict[str, Any]]
    status: str
    created_at: datetime
    extracted_fields: List[ExtractedFieldResponse]


class RunVerificationRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    document_ids: List[int] = Field(..., min_length=1)
    mode: Literal["single_document", "cross_document"] = "cross_document"


class ReviewUpdateRequest(BaseModel):
    review_status: Literal["pending_review", "approved", "rejected", "escalated"]
    review_notes: str = Field(default="", max_length=4000)


class AdaptionOptimizeRequest(BaseModel):
    max_rows: int = Field(default=20, ge=1, le=5000)
    wait_for_completion: bool = True
