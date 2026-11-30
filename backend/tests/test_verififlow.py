import csv
import io
import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import TRAINING_CSV_PATH
from app.database import Base, get_db
from app.main import app
from app.services import adaption_service
from app.services.extraction_service import extract_document_text, extract_structured_fields


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_verififlow.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def test_training_csv_schema_and_examples():
    assert TRAINING_CSV_PATH.exists(), "verification_training_data.csv must exist"
    with TRAINING_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        assert reader.fieldnames == ["instruction", "response"]
        rows = list(reader)
        assert len(rows) >= 15
        combined = " ".join(r["instruction"] + " " + r["response"] for r in rows).lower()
        assert "45,000" in combined
        assert "40,000" in combined
        assert "missing" in combined
        assert "date" in combined
        assert "vendor" in combined


def test_auth_and_ownership_isolation(client):
    reg_a = client.post(
        "/api/auth/register",
        json={
            "email": "alice@verififlow.ai",
            "full_name": "Alice Auditor",
            "password": "password123",
            "role": "analyst",
        },
    )
    assert reg_a.status_code == 200
    token_a = reg_a.json()["access_token"]

    reg_b = client.post(
        "/api/auth/register",
        json={
            "email": "bob@verififlow.ai",
            "full_name": "Bob Reviewer",
            "password": "password123",
            "role": "reviewer",
        },
    )
    assert reg_b.status_code == 200
    token_b = reg_b.json()["access_token"]

    demo_res = client.post(
        "/api/demo/run",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert demo_res.status_code == 200
    job_id = demo_res.json()["job"]["id"]
    doc_id = demo_res.json()["documents"][0]["id"]

    # Bob must NOT be able to view Alice's document or verification job
    assert client.get(f"/api/documents/{doc_id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404
    assert client.get(f"/api/verifications/{job_id}", headers={"Authorization": f"Bearer {token_b}"}).status_code == 404


def test_synthetic_demo_end_to_end_and_pdf_report(client):
    auth = client.post("/api/auth/demo").json()
    headers = {"Authorization": f"Bearer {auth['access_token']}"}

    jobs_res = client.get("/api/verifications", headers=headers)
    assert jobs_res.status_code == 200
    jobs = jobs_res.json()
    assert len(jobs) >= 1

    job = jobs[0]
    assert job["overall_verdict"] == "DISCREPANCY"
    assert job["risk_level"] == "high"
    variance = job["stage_outputs"]["stage_2_consistency"]["amount_variance"]
    assert variance is not None
    assert "40,000" in variance["expected"]
    assert "45,000" in variance["actual"]
    assert "5,000" in variance["difference"]

    # Human review update
    review_res = client.patch(
        f"/api/verifications/{job['id']}/review",
        headers=headers,
        json={"review_status": "escalated", "review_notes": "Hold payment pending vendor credit note."},
    )
    assert review_res.status_code == 200
    assert review_res.json()["review_status"] == "escalated"

    # Download generated ReportLab PDF
    report_id = job["report_id"]
    assert report_id is not None
    dl = client.get(f"/api/reports/{report_id}/download", headers=headers)
    assert dl.status_code == 200
    assert dl.headers["content-type"] == "application/pdf"
    assert dl.content[:4] == b"%PDF"


def test_tesseract_ocr_extraction_on_synthetic_png(tmp_path):
    from PIL import ImageFont
    img_path = tmp_path / "scanned_invoice.png"
    img = Image.new("RGB", (1100, 500), color="white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default(size=24)
    except TypeError:
        font = ImageFont.load_default()
    lines = [
        "TAX INVOICE",
        "Invoice Number: INV-OCR-771",
        "Vendor: Orion Logistics Ltd",
        "Invoice Date: 2026-06-15",
        "Total Invoice Amount: Rs. 25,000",
    ]
    y = 40
    for line in lines:
        draw.text((40, y), line, fill="black", font=font)
        y += 70
    img.save(img_path)

    res = extract_document_text(img_path, "image/png")
    assert res["extraction_method"] == "tesseract_ocr"
    assert res["page_count"] == 1
    assert "INV" in res["raw_text"] or "Orion" in res["raw_text"]
    fields = extract_structured_fields(res["pages"], "invoice")
    assert len(fields) >= 2


def test_adaption_missing_key_never_fabricates_success(client, monkeypatch):
    monkeypatch.setenv("ADAPTION_API_KEY", "")
    auth = client.post("/api/auth/demo").json()
    headers = {"Authorization": f"Bearer {auth['access_token']}"}

    overview = client.get("/api/adaption/overview", headers=headers).json()
    assert overview["api_key_configured"] is False
    assert overview["sdk_installed"] is True

    opt = client.post(
        "/api/adaption/optimize",
        headers=headers,
        json={"max_rows": 20, "wait_for_completion": True},
    ).json()
    assert opt["processing_status"] == "failed"
    assert "ADAPTION_API_KEY" in opt["error_message"]


def test_adaption_pipeline_with_mocked_sdk(client, monkeypatch):
    monkeypatch.setenv("ADAPTION_API_KEY", "pt_test_mock_key")
    auth = client.post("/api/auth/demo").json()
    headers = {"Authorization": f"Bearer {auth['access_token']}"}

    mock_client = MagicMock()
    mock_client.datasets.upload_file.return_value = SimpleNamespace(dataset_id="ds_src_123")
    mock_client.datasets.get_status.return_value = SimpleNamespace(
        dataset_id="ds_src_123",
        status="awaiting_input",
        row_count=20,
        error_data=None,
    )
    mock_client.datasets.run.return_value = SimpleNamespace(
        run_id="run_999",
        dataset_id="ds_adapted_456",
        estimated_minutes=1.5,
        estimated_credits_consumed=2.0,
    )
    mock_client.datasets.wait_for_completion.return_value = SimpleNamespace(
        dataset_id="ds_adapted_456",
        status="succeeded",
        row_count=20,
        error_data=None,
    )
    mock_eval = SimpleNamespace(
        grade_before="C",
        grade_after="A",
        score_before=68.0,
        score_after=92.5,
        improvement_percent=36.0,
    )
    mock_client.datasets.get.return_value = SimpleNamespace(
        dataset_id="ds_adapted_456",
        name="VerifiFlow Verification Training Data",
        status="succeeded",
        row_count=20,
        evaluation_summary=mock_eval,
        error_data=None,
    )
    mock_client.datasets.get_evaluation.return_value = {"overall_pass": True}

    with patch.object(adaption_service, "Adaption", return_value=mock_client):
        res = client.post(
            "/api/adaption/optimize",
            headers=headers,
            json={"max_rows": 100, "wait_for_completion": True},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["dataset_id"] == "ds_adapted_456"
        assert body["ingestion_status"] == "ingested"
        assert body["processing_status"] == "succeeded"
        assert body["row_count"] == 20
        assert body["job_specification"]["max_rows"] == 20
        assert mock_client.datasets.run.call_args.kwargs["job_specification"] == {"max_rows": 20}
        assert body["evaluation_summary"]["summary"]["grade_after"] == "A"

        status_res = client.get("/api/adaption/status/ds_adapted_456", headers=headers)
        assert status_res.status_code == 200
        assert status_res.json()["processing_status"] == "succeeded"
