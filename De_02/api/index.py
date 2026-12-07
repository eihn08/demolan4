"""
FastAPI Backend cho Mộc Sáng Data Analytics Agent (Vercel Python Serverless Function)
Hỗ trợ chạy trên dữ liệu mặc định public/Du_lieu/De_02/ HOẶC file CSV tải lên theo thời gian thực,
cung cấp xem trước 20 dòng đầu, tải xuống trực tiếp các tệp CSV/JSON, và tự động phục hồi trạng thái
khi Vercel Serverless khởi động lạnh (cold start).
"""

from __future__ import annotations

import csv
import shutil
import sys
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agent_skills.skill_1_data_prep import (
    CATALOG_REQUIRED_COLUMNS,
    REQUIRED_COLUMNS,
    run_data_prep,
    validate_csv_file_basic,
)
from agent_skills.skill_2_eda_hypothesis import run_eda_and_hypothesis
from agent_skills.skill_3_kpi_diagnostic import run_kpi_diagnostic
from agent_skills.skill_4_qa_testing import run_qa_suite

def _find_default_data_dir() -> Path:
    """Đọc trực tiếp thư mục dữ liệu Đề 02 đã đóng gói ngay trong api/data/ (luôn có sẵn trên Vercel)."""
    candidates = [
        Path(__file__).resolve().parent / "data",
        ROOT_DIR / "api" / "data",
        ROOT_DIR / "public" / "Du_lieu" / "De_02",
        Path.cwd() / "api" / "data",
        Path.cwd() / "public" / "Du_lieu" / "De_02",
    ]
    for p in candidates:
        if (p / "schema_mapping.json").exists() and (p / "source_A.csv").exists():
            return p
    return candidates[0]


DEFAULT_DATA_DIR = _find_default_data_dir()
DEFAULT_OUTPUT_DIR = Path("/tmp/outputs")
SESSIONS_ROOT = Path("/tmp/mocsang_sessions")

ALLOWED_DOWNLOAD_FILES = {
    "clean.csv": "text/csv; charset=utf-8",
    "quarantine.csv": "text/csv; charset=utf-8",
    "duplicates.csv": "text/csv; charset=utf-8",
    "monthly_store_summary.csv": "text/csv; charset=utf-8",
    "quality_report.json": "application/json; charset=utf-8",
    "eda_report.json": "application/json; charset=utf-8",
    "kpi_diagnostic_report.json": "application/json; charset=utf-8",
    "qa_report.json": "application/json; charset=utf-8",
}

app = FastAPI(
    title="Mộc Sáng Data Analytics Agent API",
    version="1.1.0",
    description="Deterministic Python Analytics Engine cho Đề 02 (Chuỗi cà phê Mộc Sáng).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _resolve_dirs(session_id: Optional[str]) -> tuple[Path, Path]:
    """Trả về (data_dir, output_dir) tương ứng phiên upload hoặc dữ liệu mặc định."""
    global DEFAULT_DATA_DIR
    if not (DEFAULT_DATA_DIR / "source_A.csv").exists():
        DEFAULT_DATA_DIR = _find_default_data_dir()
    if session_id:
        safe_id = "".join(ch for ch in session_id if ch.isalnum() or ch in "-_")
        sess_data = SESSIONS_ROOT / safe_id / "data"
        sess_out = SESSIONS_ROOT / safe_id / "outputs"
        if sess_data.exists():
            sess_out.mkdir(parents=True, exist_ok=True)
            return sess_data, sess_out
    DEFAULT_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    return DEFAULT_DATA_DIR, DEFAULT_OUTPUT_DIR


def _read_csv_preview(path: Path, limit: int = 20) -> Dict[str, Any]:
    """Đọc tối đa `limit` dòng đầu của tệp CSV để hiển thị xem trước trên giao diện."""
    if not path.exists():
        return {"columns": [], "rows": [], "total_previewed": 0}
    rows: List[Dict[str, str]] = []
    columns: List[str] = []
    with open(path, mode="r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        columns = list(reader.fieldnames or [])
        for idx, r in enumerate(reader):
            if idx >= limit:
                break
            rows.append({k: ("" if v is None else str(v)) for k, v in r.items() if k is not None})
    return {"columns": columns, "rows": rows, "total_previewed": len(rows)}


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    data_dir, _ = _resolve_dirs(None)
    files = sorted([p.name for p in data_dir.iterdir()]) if data_dir.exists() else []
    return {
        "status": "ok",
        "service": "moc-sang-analytics-agent-api",
        "dataset_dir": str(data_dir),
        "dataset_exists": (data_dir / "source_A.csv").exists(),
        "files_count": len(files),
        "files": files,
        "skills": [
            "skill_1_data_prep",
            "skill_2_eda_hypothesis",
            "skill_3_kpi_diagnostic",
            "skill_4_qa_testing",
        ],
    }


@app.post("/api/upload")
async def upload_dataset_files(files: List[UploadFile] = File(...)) -> Dict[str, Any]:
    """
    Nhận các tệp CSV do giảng viên tải lên (source_A.csv, source_B.csv, replay_batch.csv...),
    lưu vào phiên tạm `/tmp/mocsang_sessions/<session_id>/data/` và kế thừa các bảng danh mục
    còn lại từ `public/Du_lieu/De_02/` để Agent xử lý ngay theo thời gian thực.
    """
    if not files:
        raise HTTPException(status_code=400, detail="Chưa có tệp CSV nào được tải lên.")

    session_id = uuid.uuid4().hex[:12]
    sess_data = SESSIONS_ROOT / session_id / "data"
    sess_out = SESSIONS_ROOT / session_id / "outputs"
    sess_data.mkdir(parents=True, exist_ok=True)
    sess_out.mkdir(parents=True, exist_ok=True)

    # Sao chép các tệp mặc định làm nền (schema_mapping.json, units, items, parties, targets, context, events...)
    for src_file in DEFAULT_DATA_DIR.iterdir():
        if src_file.is_file():
            shutil.copy2(src_file, sess_data / src_file.name)

    uploaded_names: List[str] = []
    for up in files:
        fname = Path(up.filename or "").name
        if not fname.endswith(".csv") and not fname.endswith(".json"):
            shutil.rmtree(SESSIONS_ROOT / session_id, ignore_errors=True)
            raise HTTPException(
                status_code=400,
                detail=f"Không thể chạy phân tích: Tệp {fname} đang sai định dạng (chỉ chấp nhận tệp .csv hoặc .json).",
            )
        content = await up.read()
        target_file = sess_data / fname
        target_file.write_bytes(content)

        # Kiểm tra ngay lập tức tệp CSV vừa tải lên (rỗng, lỗi mã hóa, thiếu cột bắt buộc)
        if fname.endswith(".csv"):
            headers, _, fmt_err = validate_csv_file_basic(target_file)
            if fmt_err is not None or headers is None:
                shutil.rmtree(SESSIONS_ROOT / session_id, ignore_errors=True)
                raise HTTPException(status_code=400, detail=fmt_err)
            if fname in CATALOG_REQUIRED_COLUMNS:
                missing_cat = [c for c in CATALOG_REQUIRED_COLUMNS[fname] if c not in headers]
                if missing_cat:
                    shutil.rmtree(SESSIONS_ROOT / session_id, ignore_errors=True)
                    raise HTTPException(
                        status_code=400,
                        detail=f"Không thể chạy phân tích: Tệp {fname} đang thiếu các cột bắt buộc sau: {', '.join(missing_cat)}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
                    )
            elif fname in {"source_A.csv", "source_B.csv", "replay_batch.csv"}:
                import json as _json

                mapping = _json.loads((sess_data / "schema_mapping.json").read_text(encoding="utf-8-sig"))
                col_map = mapping.get(fname, {c: c for c in REQUIRED_COLUMNS})
                mapped = [col_map.get(h, h) for h in headers]
                missing_tx = [c for c in REQUIRED_COLUMNS if c not in mapped]
                if missing_tx:
                    shutil.rmtree(SESSIONS_ROOT / session_id, ignore_errors=True)
                    raise HTTPException(
                        status_code=400,
                        detail=f"Không thể chạy phân tích: Tệp {fname} đang thiếu các cột bắt buộc sau: {', '.join(missing_tx)}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
                    )

        uploaded_names.append(fname)

    return {
        "status": "UPLOADED",
        "session_id": session_id,
        "uploaded_files": uploaded_names,
        "message": f"Đã kiểm tra hợp lệ và tiếp nhận {len(uploaded_names)} tệp vào phiên {session_id}.",
    }


@app.post("/api/skills/1-data-prep")
def trigger_skill_1(
    session_id: Optional[str] = Query(default=None),
    outlier_iqr_multiplier: float = Query(default=1.5),
    max_order_revenue_flag: Optional[float] = Query(default=None),
    max_wait_minutes_flag: Optional[float] = Query(default=None),
    normalize_case_trim: bool = Query(default=True),
    event_agg_method: str = Query(default="mean"),
    missing_feedback_mode: str = Query(default="keep_null"),
) -> Dict[str, Any]:
    data_dir, out_dir = _resolve_dirs(session_id)
    t0 = time.perf_counter()
    res = run_data_prep(
        data_dir,
        out_dir,
        outlier_iqr_multiplier=outlier_iqr_multiplier,
        max_order_revenue_flag=max_order_revenue_flag,
        max_wait_minutes_flag=max_wait_minutes_flag,
        normalize_case_trim=normalize_case_trim,
        event_agg_method=event_agg_method,
        missing_feedback_mode=missing_feedback_mode,
    )
    duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    res["duration_ms"] = duration_ms
    res["session_id"] = session_id
    if res.get("status") == "COMPLETED":
        res["previews"] = {
            "clean": _read_csv_preview(out_dir / "clean.csv", 20),
            "quarantine": _read_csv_preview(out_dir / "quarantine.csv", 20),
            "duplicates": _read_csv_preview(out_dir / "duplicates.csv", 20),
        }
    return res


@app.post("/api/skills/2-eda")
def trigger_skill_2(
    session_id: Optional[str] = Query(default=None),
    event_agg_method: Optional[str] = Query(default=None),
    missing_feedback_mode: Optional[str] = Query(default=None),
    deep_discount_threshold: float = Query(default=0.15),
    rejoin: bool = Query(default=False),
) -> Dict[str, Any]:
    data_dir, out_dir = _resolve_dirs(session_id)
    updated_s1 = None
    if rejoin or not (out_dir / "clean.csv").exists():
        prep_res = run_data_prep(
            data_dir,
            out_dir,
            event_agg_method=event_agg_method or "mean",
            missing_feedback_mode=missing_feedback_mode or "keep_null",
        )
        if prep_res.get("status") == "HARD_STOP":
            return prep_res
        updated_s1 = prep_res
    t0 = time.perf_counter()
    res = run_eda_and_hypothesis(
        out_dir / "clean.csv",
        data_dir,
        out_dir,
        deep_discount_threshold=deep_discount_threshold,
    )
    res["duration_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
    res["session_id"] = session_id
    if updated_s1 is not None:
        res["updated_gate_2"] = updated_s1.get("gate_2")
    return res


@app.post("/api/skills/3-kpi")
def trigger_skill_3(
    session_id: Optional[str] = Query(default=None),
    deep_discount_threshold: float = Query(default=0.15),
    primary_decomp_pair: str = Query(default="channel_category"),
    reviewer_note: str = Query(default=""),
) -> Dict[str, Any]:
    data_dir, out_dir = _resolve_dirs(session_id)
    if not (out_dir / "clean.csv").exists() or not (out_dir / "monthly_store_summary.csv").exists():
        prep_res = run_data_prep(data_dir, out_dir)
        if prep_res.get("status") == "HARD_STOP":
            return prep_res
    t0 = time.perf_counter()
    res = run_kpi_diagnostic(
        out_dir / "clean.csv",
        out_dir / "monthly_store_summary.csv",
        out_dir,
        deep_discount_threshold=deep_discount_threshold,
        primary_decomp_pair=primary_decomp_pair,
        reviewer_note=reviewer_note,
    )
    res["duration_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
    res["session_id"] = session_id
    return res


@app.post("/api/skills/4-qa")
def trigger_skill_4(session_id: Optional[str] = Query(default=None)) -> Dict[str, Any]:
    data_dir, out_dir = _resolve_dirs(session_id)
    t0 = time.perf_counter()
    res = run_qa_suite(data_dir, out_dir)
    res["duration_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
    res["session_id"] = session_id
    return res


@app.post("/api/pipeline/run")
def run_full_pipeline(session_id: Optional[str] = Query(default=None)) -> Dict[str, Any]:
    """Chạy trọn bộ 4 Skills trong một lần gọi (tối ưu cho Vercel Serverless không bị cold-start mất /tmp)."""
    data_dir, out_dir = _resolve_dirs(session_id)
    total_t0 = time.perf_counter()

    t1 = time.perf_counter()
    s1 = run_data_prep(data_dir, out_dir)
    s1["duration_ms"] = round((time.perf_counter() - t1) * 1000.0, 2)
    if s1.get("status") == "HARD_STOP":
        return {
            "status": "HARD_STOP",
            "session_id": session_id,
            "skill_1": s1,
            "total_duration_ms": round((time.perf_counter() - total_t0) * 1000.0, 2),
        }

    s1["previews"] = {
        "clean": _read_csv_preview(out_dir / "clean.csv", 20),
        "quarantine": _read_csv_preview(out_dir / "quarantine.csv", 20),
        "duplicates": _read_csv_preview(out_dir / "duplicates.csv", 20),
    }

    t2 = time.perf_counter()
    s2 = run_eda_and_hypothesis(out_dir / "clean.csv", data_dir, out_dir)
    s2["duration_ms"] = round((time.perf_counter() - t2) * 1000.0, 2)

    t3 = time.perf_counter()
    s3 = run_kpi_diagnostic(out_dir / "clean.csv", out_dir / "monthly_store_summary.csv", out_dir)
    s3["duration_ms"] = round((time.perf_counter() - t3) * 1000.0, 2)

    t4 = time.perf_counter()
    s4 = run_qa_suite(data_dir, out_dir)
    s4["duration_ms"] = round((time.perf_counter() - t4) * 1000.0, 2)

    return {
        "status": "COMPLETED",
        "session_id": session_id,
        "total_duration_ms": round((time.perf_counter() - total_t0) * 1000.0, 2),
        "skill_1": s1,
        "skill_2": s2,
        "skill_3": s3,
        "skill_4": s4,
    }


@app.get("/api/download/{filename}")
def download_output_file(
    filename: str,
    session_id: Optional[str] = Query(default=None),
) -> FileResponse:
    """Tải xuống trực tiếp các tệp CSV/JSON đầu ra; tự động tái tạo nếu Vercel vừa cold-start."""
    if filename not in ALLOWED_DOWNLOAD_FILES:
        raise HTTPException(status_code=404, detail=f"Tệp '{filename}' không nằm trong danh sách cho phép tải.")

    data_dir, out_dir = _resolve_dirs(session_id)
    target = out_dir / filename

    if not target.exists():
        if filename in {"clean.csv", "quarantine.csv", "duplicates.csv", "monthly_store_summary.csv", "quality_report.json"}:
            run_data_prep(data_dir, out_dir)
        elif filename == "eda_report.json":
            if not (out_dir / "clean.csv").exists():
                run_data_prep(data_dir, out_dir)
            run_eda_and_hypothesis(out_dir / "clean.csv", data_dir, out_dir)
        elif filename == "kpi_diagnostic_report.json":
            if not (out_dir / "clean.csv").exists():
                run_data_prep(data_dir, out_dir)
            run_kpi_diagnostic(out_dir / "clean.csv", out_dir / "monthly_store_summary.csv", out_dir)
        elif filename == "qa_report.json":
            run_qa_suite(data_dir, out_dir)

    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tệp '{filename}'.")

    return FileResponse(
        path=target,
        media_type=ALLOWED_DOWNLOAD_FILES[filename],
        filename=filename,
    )
