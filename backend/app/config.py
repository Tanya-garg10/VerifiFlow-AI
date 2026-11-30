import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent

load_dotenv(ROOT_DIR / ".env")
load_dotenv(BASE_DIR / ".env")

UPLOAD_DIR = BASE_DIR / "uploads"
REPORTS_DIR = BASE_DIR / "reports"
DATA_DIR = BASE_DIR / "data"
SAMPLES_DIR = DATA_DIR / "samples"
TRAINING_CSV_PATH = DATA_DIR / "verification_training_data.csv"

for _dir in (UPLOAD_DIR, REPORTS_DIR, DATA_DIR, SAMPLES_DIR):
    _dir.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    f"sqlite:///{(BASE_DIR / 'verififlow.db').as_posix()}",
)

JWT_SECRET = os.environ.get("JWT_SECRET") or secrets.token_hex(32)
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 24

ADAPTION_API_KEY = os.environ.get("ADAPTION_API_KEY", "").strip()
ADAPTION_INFERENCE_MODEL = os.environ.get("ADAPTION_INFERENCE_MODEL", "qwen3.5-397b").strip()
ADAPTION_TIMEOUT_SECONDS = int(os.environ.get("ADAPTION_TIMEOUT_SECONDS", "300"))

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".docx"}
MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB
