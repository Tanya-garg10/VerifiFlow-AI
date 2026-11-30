import csv
import json
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

from sqlalchemy.orm import Session

import adaption
from adaption import (
    APIConnectionError,
    APIError,
    APIStatusError,
    APITimeoutError,
    Adaption,
    AuthenticationError,
    DatasetTimeout,
    PollTimeout,
)

from app.config import (
    ADAPTION_INFERENCE_MODEL,
    ADAPTION_TIMEOUT_SECONDS,
    TRAINING_CSV_PATH,
)
from app.models import AdaptionDatasetJob


def get_adaption_api_key() -> str:
    return os.environ.get("ADAPTION_API_KEY", "").strip()


def _serialize_model(obj: Any) -> Any:
    if obj is None:
        return None
    if hasattr(obj, "model_dump"):
        return obj.model_dump(mode="json")
    if hasattr(obj, "dict"):
        return obj.dict()
    if isinstance(obj, dict):
        return {k: _serialize_model(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_serialize_model(v) for v in obj]
    if hasattr(obj, "__dict__"):
        return {k: _serialize_model(v) for k, v in vars(obj).items() if not k.startswith("_")}
    return obj


def get_training_csv_stats() -> Tuple[bool, int]:
    if not TRAINING_CSV_PATH.exists():
        return False, 0
    with TRAINING_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        return True, len(rows)


def get_sdk_overview_meta() -> Dict[str, Any]:
    api_key = get_adaption_api_key()
    csv_exists, csv_rows = get_training_csv_stats()
    return {
        "api_key_configured": bool(api_key),
        "sdk_installed": True,
        "sdk_version": getattr(adaption, "__version__", "0.20.0"),
        "inference_model": ADAPTION_INFERENCE_MODEL,
        "training_csv_exists": csv_exists,
        "training_csv_rows": csv_rows,
    }


def _create_client() -> Adaption:
    api_key = get_adaption_api_key()
    if not api_key:
        raise ValueError("ADAPTION_API_KEY is not configured in backend environment variables.")
    return Adaption(api_key=api_key, timeout=float(ADAPTION_TIMEOUT_SECONDS))


def run_adaptive_data_pipeline(
    db: Session,
    user_id: Optional[int],
    max_rows: int = 100,
    wait_for_completion: bool = True,
) -> AdaptionDatasetJob:
    """
    Uploads backend/data/verification_training_data.csv using the official Adaption SDK,
    tracks ingestion, launches Adaptive Data with instruction/response mapping,
    waits for actual completion (when requested), and persists real evaluation metrics.
    Never fabricates successful responses or evaluation results.
    """
    column_mapping = {"prompt": "instruction", "completion": "response"}
    job_spec = {"max_rows": max_rows}

    record = AdaptionDatasetJob(
        user_id=user_id,
        dataset_name=TRAINING_CSV_PATH.name,
        csv_path=str(TRAINING_CSV_PATH),
        ingestion_status="initializing",
        processing_status="pending",
        column_mapping_json=json.dumps(column_mapping),
        job_specification_json=json.dumps(job_spec),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    if not TRAINING_CSV_PATH.exists():
        record.ingestion_status = "failed"
        record.processing_status = "failed"
        record.error_message = f"Training CSV not found at {TRAINING_CSV_PATH}"
        db.commit()
        db.refresh(record)
        return record

    try:
        client = _create_client()
    except ValueError as exc:
        record.ingestion_status = "failed"
        record.processing_status = "failed"
        record.error_message = str(exc)
        db.commit()
        db.refresh(record)
        return record

    try:
        # Step 1: Upload dataset file
        record.ingestion_status = "uploading"
        db.commit()

        upload = client.datasets.upload_file(
            str(TRAINING_CSV_PATH),
            name="VerifiFlow Verification Training Data",
        )
        source_dataset_id = upload.dataset_id
        record.dataset_id = source_dataset_id
        record.ingestion_status = "ingesting"
        db.commit()

        # Step 2: Poll until upload ingestion registers row_count or reaches terminal/awaiting state
        ingest_deadline = time.monotonic() + min(120, ADAPTION_TIMEOUT_SECONDS)
        ingest_status = None
        while time.monotonic() < ingest_deadline:
            ingest_status = client.datasets.get_status(source_dataset_id)
            if ingest_status.status == "failed":
                err_msg = (
                    str(_serialize_model(ingest_status.error_data))
                    if ingest_status.error_data
                    else "Dataset ingestion failed on Adaption."
                )
                record.ingestion_status = "failed"
                record.processing_status = "failed"
                record.error_message = err_msg
                db.commit()
                db.refresh(record)
                return record
            if ingest_status.row_count is not None:
                record.row_count = ingest_status.row_count
                record.ingestion_status = "ingested"
                db.commit()
                break
            time.sleep(2)
        else:
            record.ingestion_status = "timeout"
            record.processing_status = "failed"
            record.error_message = "Timed out waiting for Adaption dataset ingestion row_count."
            db.commit()
            db.refresh(record)
            return record

        # Step 3: Run Adaptive Data job with exact column mapping (clamping max_rows to dataset row_count)
        effective_max_rows = max_rows
        if ingest_status.row_count and ingest_status.row_count > 0:
            effective_max_rows = min(max_rows, ingest_status.row_count)
        job_spec = {"max_rows": effective_max_rows}
        record.job_specification_json = json.dumps(job_spec)
        db.commit()

        run_res = client.datasets.run(
            source_dataset_id,
            column_mapping=column_mapping,
            job_specification=job_spec,
            training_type="instruction_dataset",
        )
        active_dataset_id = run_res.dataset_id or source_dataset_id
        record.dataset_id = active_dataset_id
        record.estimated_minutes = run_res.estimated_minutes
        record.estimated_credits = run_res.estimated_credits_consumed
        record.processing_status = "running"
        db.commit()

        # Step 4: Wait for completion if requested
        if wait_for_completion:
            final_status = client.datasets.wait_for_completion(
                active_dataset_id,
                initial_interval=2.0,
                max_interval=15.0,
                timeout=float(ADAPTION_TIMEOUT_SECONDS),
            )
            record.processing_status = final_status.status
            if final_status.row_count is not None:
                record.row_count = final_status.row_count
            if final_status.status == "failed":
                record.error_message = (
                    str(_serialize_model(final_status.error_data))
                    if final_status.error_data
                    else "Adaptive Data processing failed."
                )

        # Step 5: Retrieve dataset details & real evaluation summary
        dataset_details = client.datasets.get(active_dataset_id)
        record.processing_status = dataset_details.status
        if dataset_details.row_count is not None:
            record.row_count = dataset_details.row_count

        eval_payload: Dict[str, Any] = {}
        if dataset_details.evaluation_summary is not None:
            eval_payload["summary"] = _serialize_model(dataset_details.evaluation_summary)

        try:
            detailed_eval = client.datasets.get_evaluation(active_dataset_id)
            eval_payload["detailed"] = _serialize_model(detailed_eval)
        except Exception:
            # Evaluation endpoint may not yet be populated if job is still running or skipped
            pass

        if eval_payload:
            record.evaluation_summary_json = json.dumps(eval_payload)

        record.raw_response_json = json.dumps(_serialize_model(dataset_details))
        if dataset_details.status == "succeeded":
            record.completed_at = datetime.now(timezone.utc)
        elif dataset_details.status == "failed" and not record.error_message:
            record.error_message = (
                str(_serialize_model(dataset_details.error_data))
                if dataset_details.error_data
                else "Adaptive Data run failed."
            )

        db.commit()
        db.refresh(record)
        return record

    except AuthenticationError as exc:
        record.processing_status = "failed"
        record.error_message = f"Adaption authentication failed: {exc}"
    except (APITimeoutError, DatasetTimeout, PollTimeout) as exc:
        record.processing_status = "timeout"
        record.error_message = f"Adaption operation timed out: {exc}"
    except APIConnectionError as exc:
        record.processing_status = "failed"
        record.error_message = f"Adaption network connection error: {exc}"
    except APIStatusError as exc:
        record.processing_status = "failed"
        record.error_message = f"Adaption API error ({exc.status_code}): {exc.message}"
    except APIError as exc:
        record.processing_status = "failed"
        record.error_message = f"Adaption SDK error: {exc}"
    except Exception as exc:
        record.processing_status = "failed"
        record.error_message = f"Unexpected Adaption integration error: {exc}"

    db.commit()
    db.refresh(record)
    return record


def sync_dataset_status(db: Session, dataset_id: str) -> AdaptionDatasetJob:
    """
    Polls the live Adaption API for the current status and evaluation summary of `dataset_id`
    and updates (or creates) the local AdaptionDatasetJob record.
    """
    record = (
        db.query(AdaptionDatasetJob)
        .filter(AdaptionDatasetJob.dataset_id == dataset_id)
        .order_by(AdaptionDatasetJob.id.desc())
        .first()
    )

    client = _create_client()
    status_res = client.datasets.get_status(dataset_id)
    dataset_res = client.datasets.get(dataset_id)

    if not record:
        record = AdaptionDatasetJob(
            dataset_id=dataset_id,
            dataset_name=dataset_res.name or dataset_id,
            csv_path=str(TRAINING_CSV_PATH),
            ingestion_status="ingested",
            processing_status=status_res.status,
        )
        db.add(record)

    record.processing_status = dataset_res.status or status_res.status
    if dataset_res.row_count is not None:
        record.row_count = dataset_res.row_count
    elif status_res.row_count is not None:
        record.row_count = status_res.row_count

    if status_res.row_count is not None and record.ingestion_status not in ("ingested", "failed"):
        record.ingestion_status = "ingested"

    eval_payload: Dict[str, Any] = {}
    if dataset_res.evaluation_summary is not None:
        eval_payload["summary"] = _serialize_model(dataset_res.evaluation_summary)
    try:
        detailed_eval = client.datasets.get_evaluation(dataset_id)
        eval_payload["detailed"] = _serialize_model(detailed_eval)
    except Exception:
        pass

    if eval_payload:
        record.evaluation_summary_json = json.dumps(eval_payload)

    if dataset_res.error_data or status_res.error_data:
        record.error_message = str(_serialize_model(dataset_res.error_data or status_res.error_data))
    elif dataset_res.status == "succeeded":
        record.error_message = None
        if not record.completed_at:
            record.completed_at = datetime.now(timezone.utc)

    record.raw_response_json = json.dumps(_serialize_model(dataset_res))
    db.commit()
    db.refresh(record)
    return record


def analyze_anomalies_with_adaption(
    evidence_summary: Dict[str, Any],
) -> Tuple[bool, Optional[str], Optional[str], Optional[str]]:
    """
    Calls Adaption Responses API (`client.responses.create`) when ADAPTION_API_KEY is configured
    to explain anomalies strictly grounded in extracted document evidence.
    Returns (used, output_text, model_name, error_reason).
    """
    if not get_adaption_api_key():
        return (
            False,
            None,
            None,
            "ADAPTION_API_KEY is not configured; Stage 3 executed deterministic pattern analysis only.",
        )

    try:
        client = _create_client()
        instructions = (
            "You are a senior financial audit and document compliance analyst. "
            "Given verified structured fields and deterministic discrepancy checks from documents, "
            "write a concise, evidence-backed anomaly explanation and audit recommendation. "
            "Do NOT invent any numbers, vendor names, or page numbers not present in the provided JSON."
        )
        prompt = (
            "Analyze the following document verification evidence JSON and provide a clear, "
            "factual 3-sentence anomaly assessment and recommended reviewer action:\n\n"
            f"{json.dumps(evidence_summary, indent=2)}"
        )
        response = client.responses.create(
            model=ADAPTION_INFERENCE_MODEL,
            instructions=instructions,
            input=prompt,
            max_output_tokens=320,
            temperature=0.1,
        )
        output_text = getattr(response, "output_text", None)
        if not output_text:
            return False, None, ADAPTION_INFERENCE_MODEL, "Adaption inference returned empty text."
        return True, output_text.strip(), ADAPTION_INFERENCE_MODEL, None
    except Exception as exc:
        return False, None, ADAPTION_INFERENCE_MODEL, f"Adaption inference error: {exc}"
