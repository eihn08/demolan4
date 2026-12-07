"""
Skill 1: Chuẩn bị, Làm sạch, Đối soát & Chống nổ dòng (Anti-Fanout Join)
Dự án: Trợ lý Phân tích Dữ liệu Mộc Sáng (Đề 02)

Bổ sung lớp kiểm soát nghiêm ngặt tệp đầu vào trước khi ghi đè bất kỳ kết quả nào:
1. Kiểm tra đủ 8 tệp nền tảng bắt buộc (source_A, source_B, units, items, parties, targets, context, events).
2. Kiểm tra tệp rỗng (0 byte / 0 dòng dữ liệu / chỉ có tiêu đề) hoặc lỗi mã hóa/định dạng CSV.
3. Kiểm tra đủ cột bắt buộc cho cả bảng giao dịch (đối chiếu schema_mapping.json) và 6 bảng danh mục/bổ sung.
4. Kiểm tra đủ dữ liệu sạch & giao dịch hoàn tất (COMPLETED > 0) để tính chỉ số kinh doanh.
Nếu vi phạm -> trả về HARD_STOP kèm thông báo tiếng Việt rõ ràng, giữ nguyên kết quả hợp lệ trước đó.
"""

from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

REQUIRED_COLUMNS: List[str] = [
    "record_id",
    "record_date",
    "store_id",
    "menu_id",
    "customer_id",
    "channel",
    "quantity",
    "unit_price",
    "unit_cost",
    "discount_rate",
    "status",
    "wait_minutes",
]

DEFAULT_SCHEMA_MAPPING: Dict[str, Dict[str, str]] = {
    "source_A.csv": {c: c for c in REQUIRED_COLUMNS},
    "source_B.csv": {f"src_{c}": c for c in REQUIRED_COLUMNS},
}

REQUIRED_FOUNDATION_FILES: List[str] = [
    "source_A.csv",
    "source_B.csv",
    "units.csv",
    "items.csv",
    "parties.csv",
    "targets.csv",
    "context.csv",
    "events.csv",
]

CATALOG_REQUIRED_COLUMNS: Dict[str, List[str]] = {
    "units.csv": ["store_id", "unit_name", "region"],
    "items.csv": ["menu_id", "item_name", "category", "standard_price"],
    "parties.csv": ["customer_id", "segment"],
    "targets.csv": ["month", "store_id", "revenue_target"],
    "context.csv": ["month", "store_id", "promo_index", "operating_days"],
    "events.csv": ["event_id", "record_id", "event_type", "event_date", "event_score"],
}

BUSINESS_COMPARE_COLUMNS: List[str] = [
    "record_date",
    "store_id",
    "menu_id",
    "customer_id",
    "channel",
    "quantity",
    "unit_price",
    "unit_cost",
    "discount_rate",
    "status",
    "wait_minutes",
]

VALID_CHANNELS = {"DINE_IN", "TAKEAWAY", "DELIVERY"}
VALID_STATUSES = {"COMPLETED", "CANCELLED", "RETURNED"}
DEFAULT_OUTPUT_DIR = Path("/tmp/outputs")

_DATE_ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_DATE_DMY_RE = re.compile(r"^\d{2}/\d{2}/\d{4}$")


@dataclass
class GateResult:
    gate_id: str
    status: str  # AUTO_PASS | REQUIRES_APPROVAL | HARD_STOP
    metrics: Dict[str, Any] = field(default_factory=dict)
    violations: List[str] = field(default_factory=list)
    recommended_action: str = ""


def _hard_stop_response(error_code: str, message_vi: str, metrics: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Trả về gói lỗi HARD_STOP chuẩn hóa bằng tiếng Việt, tuyệt đối không ghi đè tệp kết quả cũ."""
    gate_1 = GateResult(
        gate_id="GATE_1_SCHEMA_AND_CONTROL_TOTAL",
        status="HARD_STOP",
        metrics=metrics or {},
        violations=[message_vi],
        recommended_action="Hệ thống đã dừng xử lý và bảo toàn nguyên vẹn kết quả hợp lệ trước đó. Vui lòng kiểm tra lại tệp đầu vào.",
    )
    return {
        "skill": "skill_1_data_prep",
        "status": "HARD_STOP",
        "error_code": error_code,
        "error": message_vi,
        "gate_1": gate_1.__dict__,
    }


def validate_csv_file_basic(file_path: Path) -> Tuple[Optional[List[str]], int, Optional[str]]:
    """
    Kiểm tra tệp CSV có tồn tại, không rỗng, đọc đúng UTF-8/CSV và có ít nhất 1 dòng dữ liệu.
    Trả về (headers, data_row_count, error_message_vi).
    """
    if not file_path.exists() or file_path.stat().st_size == 0:
        return None, 0, f"Không thể chạy phân tích: Tệp {file_path.name} đang bị rỗng hoặc sai định dạng CSV."

    try:
        with open(file_path, mode="r", encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            headers = next(reader, None)
            if not headers or all(not h.strip() for h in headers):
                return None, 0, f"Không thể chạy phân tích: Tệp {file_path.name} đang bị rỗng hoặc sai định dạng CSV."
            data_count = 0
            for row in reader:
                if any(cell.strip() for cell in row):
                    data_count += 1
                    break  # Chỉ cần xác nhận có ít nhất 1 dòng dữ liệu hợp lệ ở bước kiểm tra nhanh
            if data_count == 0:
                return None, 0, f"Không thể chạy phân tích: Tệp {file_path.name} đang bị rỗng hoặc sai định dạng CSV."
            return [h.strip() for h in headers], data_count, None
    except (UnicodeDecodeError, csv.Error, OSError):
        return None, 0, f"Không thể chạy phân tích: Tệp {file_path.name} đang bị rỗng hoặc sai định dạng CSV."


def _parse_strict_date(raw_val: str) -> Optional[str]:
    """Chỉ chấp nhận đúng 2 định dạng YYYY-MM-DD hoặc DD/MM/YYYY và ngày hợp lệ trên lịch."""
    s = (raw_val or "").strip()
    if not s:
        return None
    if _DATE_ISO_RE.match(s):
        try:
            dt = datetime.strptime(s, "%Y-%m-%d")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            return None
    if _DATE_DMY_RE.match(s):
        try:
            dt = datetime.strptime(s, "%d/%m/%Y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            return None
    return None


def _parse_decimal(raw_val: str) -> Optional[Decimal]:
    """Bỏ dấu phẩy hàng nghìn (,) trước khi chuyển Decimal; không tự bù giá trị khuyết."""
    s = (raw_val or "").strip()
    if not s:
        return None
    cleaned = s.replace(",", "")
    try:
        val = Decimal(cleaned)
        if not val.is_finite():
            return None
        return val
    except InvalidOperation:
        return None


def _read_source_with_mapping(
    file_path: Path,
    col_mapping: Dict[str, str],
) -> Tuple[List[Dict[str, Any]], List[str], Optional[str]]:
    """Đọc tệp CSV nguồn (UTF-8 BOM), kiểm tra định dạng/rỗng/thiếu cột và gắn source_file, source_row."""
    headers, _, fmt_err = validate_csv_file_basic(file_path)
    if fmt_err is not None or headers is None:
        return [], [], fmt_err

    mapped_headers = [col_mapping.get(h, h) for h in headers]
    missing_cols = [c for c in REQUIRED_COLUMNS if c not in mapped_headers]
    if missing_cols:
        return [], missing_cols, None

    rows: List[Dict[str, Any]] = []
    try:
        with open(file_path, mode="r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for idx, raw_row in enumerate(reader, start=1):
                rec: Dict[str, Any] = {}
                for orig_k, val in raw_row.items():
                    if orig_k is None:
                        continue
                    target_k = col_mapping.get(orig_k.strip(), orig_k.strip())
                    rec[target_k] = "" if val is None else str(val)
                rec["source_file"] = file_path.name
                rec["source_row"] = idx
                rows.append(rec)
    except (UnicodeDecodeError, csv.Error, OSError):
        return [], [], f"Không thể chạy phân tích: Tệp {file_path.name} đang bị rỗng hoặc sai định dạng CSV."

    return rows, [], None


def _normalize_business_tuple(rec: Dict[str, Any]) -> Tuple[str, ...]:
    """Chuẩn hóa nội dung nghiệp vụ của bản ghi để so sánh tương đương khi khử trùng."""
    parsed_date = _parse_strict_date(rec.get("record_date", "")) or rec.get("record_date", "").strip()
    norm_vals = [parsed_date]
    for col in BUSINESS_COMPARE_COLUMNS[1:]:
        v = (rec.get(col, "") or "").strip()
        if col in {"store_id", "menu_id", "customer_id", "channel", "status"}:
            v = v.upper()
        elif col in {"quantity", "unit_price", "unit_cost", "discount_rate", "wait_minutes"}:
            dec = _parse_decimal(v)
            v = str(dec.normalize()) if dec is not None else v
        norm_vals.append(v)
    return tuple(norm_vals)


def _profile_raw_records(
    raw_rows: List[Dict[str, Any]],
    valid_stores: set,
    valid_menus: set,
    valid_customers: set,
) -> Dict[str, Any]:
    """Khảo sát chất lượng dữ liệu TRƯỚC xử lý."""
    null_counts: Dict[str, int] = {col: 0 for col in REQUIRED_COLUMNS}
    invalid_counts: Dict[str, int] = {
        "invalid_store_id": 0,
        "invalid_menu_id": 0,
        "invalid_customer_id": 0,
        "invalid_date": 0,
        "invalid_channel": 0,
        "invalid_status": 0,
        "invalid_quantity": 0,
        "invalid_unit_price": 0,
        "invalid_unit_cost": 0,
        "invalid_discount_rate": 0,
        "invalid_wait_minutes": 0,
    }
    seen_ids: set = set()
    dup_count = 0
    qty_values: List[int] = []

    for rec in raw_rows:
        for col in REQUIRED_COLUMNS:
            if not (rec.get(col, "") or "").strip():
                null_counts[col] += 1

        rid = rec["record_id"].strip().upper()
        if rid:
            if rid in seen_ids:
                dup_count += 1
            else:
                seen_ids.add(rid)

        if rec["store_id"].strip().upper() not in valid_stores:
            invalid_counts["invalid_store_id"] += 1
        if rec["menu_id"].strip().upper() not in valid_menus:
            invalid_counts["invalid_menu_id"] += 1
        if rec["customer_id"].strip().upper() not in valid_customers:
            invalid_counts["invalid_customer_id"] += 1
        if _parse_strict_date(rec["record_date"]) is None:
            invalid_counts["invalid_date"] += 1
        if rec["channel"].strip().upper() not in VALID_CHANNELS:
            invalid_counts["invalid_channel"] += 1
        if rec["status"].strip().upper() not in VALID_STATUSES:
            invalid_counts["invalid_status"] += 1

        q_dec = _parse_decimal(rec["quantity"])
        if q_dec is None or q_dec != int(q_dec) or q_dec <= 0:
            invalid_counts["invalid_quantity"] += 1
        else:
            qty_values.append(int(q_dec))

        p_dec = _parse_decimal(rec["unit_price"])
        if p_dec is None or p_dec < 0:
            invalid_counts["invalid_unit_price"] += 1

        c_dec = _parse_decimal(rec["unit_cost"])
        if c_dec is None or c_dec < 0:
            invalid_counts["invalid_unit_cost"] += 1

        d_dec = _parse_decimal(rec["discount_rate"])
        if d_dec is None or d_dec < 0 or d_dec > 1:
            invalid_counts["invalid_discount_rate"] += 1

        w_dec = _parse_decimal(rec["wait_minutes"])
        if w_dec is None or w_dec < 0:
            invalid_counts["invalid_wait_minutes"] += 1

    qty_arr = np.array(qty_values, dtype=float) if qty_values else np.array([0.0])
    q1, q3 = float(np.percentile(qty_arr, 25)), float(np.percentile(qty_arr, 75))
    iqr_upper_qty = q3 + 1.5 * (q3 - q1)
    raw_qty_outliers = int(np.sum(qty_arr > iqr_upper_qty))

    return {
        "total_raw_rows": len(raw_rows),
        "raw_dtypes": {col: "chuỗi (CSV gốc)" for col in REQUIRED_COLUMNS},
        "null_or_blank_counts": null_counts,
        "invalid_value_counts": invalid_counts,
        "duplicate_record_id_rows": dup_count,
        "pre_clean_quantity_iqr_upper": round(iqr_upper_qty, 2),
        "pre_clean_quantity_outliers_count": raw_qty_outliers,
    }


def run_data_prep(
    data_dir: str | Path,
    output_dir: str | Path = DEFAULT_OUTPUT_DIR,
    source_files: Optional[List[str]] = None,
    outlier_iqr_multiplier: float = 1.5,
    max_order_revenue_flag: Optional[float] = None,
    max_wait_minutes_flag: Optional[float] = None,
    normalize_case_trim: bool = True,
    event_agg_method: str = "mean",
    missing_feedback_mode: str = "keep_null",
) -> Dict[str, Any]:
    """
    Thực thi trọn vẹn Kỹ năng 1 với lớp kiểm soát tệp đầu vào nghiêm ngặt.
    Nếu phát hiện bất kỳ lỗi đầu vào nào -> dừng ngay (HARD_STOP) và bảo toàn kết quả cũ.
    """
    base = Path(data_dir)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    files_to_load = source_files or ["source_A.csv", "source_B.csv"]

    # BƯỚC 0A: Kiểm tra đầy đủ tệp nền tảng bắt buộc (chỉ kiểm tra toàn bộ 8 tệp khi chạy chuẩn)
    required_files = (
        REQUIRED_FOUNDATION_FILES
        if source_files is None
        else list(files_to_load)
    )
    missing_files = [fn for fn in required_files if not (base / fn).exists()]
    if missing_files:
        return _hard_stop_response(
            "MISSING_REQUIRED_FILES",
            f"Không thể chạy phân tích: Thiếu các tệp nền tảng bắt buộc sau: {', '.join(missing_files)}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
            {"missing_files": missing_files},
        )

    # BƯỚC 0B: Đọc schema_mapping.json (có fallback mặc định chuẩn Đề 02 nếu không cần ánh xạ tùy biến)
    mapping_path = base / "schema_mapping.json"
    if not mapping_path.exists():
        schema_mapping: Dict[str, Dict[str, str]] = DEFAULT_SCHEMA_MAPPING
    else:
        try:
            schema_mapping = json.loads(mapping_path.read_text(encoding="utf-8-sig"))
        except Exception as exc:
            return _hard_stop_response(
                "INVALID_SCHEMA_MAPPING",
                f"Không thể chạy phân tích: Tệp schema_mapping.json tại {mapping_path} bị hỏng hoặc sai định dạng JSON ({exc}). Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
            )

    # BƯỚC 1: Đọc & kiểm tra định dạng + thiếu cột trên source_A.csv / source_B.csv
    raw_rows: List[Dict[str, Any]] = []
    per_file_counts: Dict[str, int] = {}
    for fname in files_to_load:
        fpath = base / fname
        col_map = schema_mapping.get(fname, {c: c for c in REQUIRED_COLUMNS})
        rows, missing_cols, fmt_err = _read_source_with_mapping(fpath, col_map)
        if fmt_err is not None:
            return _hard_stop_response("EMPTY_OR_CORRUPT_CSV", fmt_err, {"file": fname})
        if missing_cols:
            return _hard_stop_response(
                "MISSING_REQUIRED_COLUMNS",
                f"Không thể chạy phân tích: Tệp {fname} đang thiếu các cột bắt buộc sau: {', '.join(missing_cols)}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
                {"file": fname, "missing_columns": missing_cols},
            )
        per_file_counts[fname] = len(rows)
        raw_rows.extend(rows)

    total_raw_rows = len(raw_rows)

    # BƯỚC 2: Kiểm tra định dạng, rỗng & cột bắt buộc trên 6 bảng danh mục/bổ sung
    for cat_file, req_cols in CATALOG_REQUIRED_COLUMNS.items():
        cat_path = base / cat_file
        if not cat_path.exists():
            return _hard_stop_response(
                "MISSING_REQUIRED_FILES",
                f"Không thể chạy phân tích: Thiếu tệp danh mục bắt buộc {cat_file}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
                {"missing_files": [cat_file]},
            )
        headers, _, fmt_err = validate_csv_file_basic(cat_path)
        if fmt_err is not None or headers is None:
            return _hard_stop_response("EMPTY_OR_CORRUPT_CSV", fmt_err or f"Tệp {cat_file} không hợp lệ.", {"file": cat_file})
        missing_cat_cols = [c for c in req_cols if c not in headers]
        if missing_cat_cols:
            return _hard_stop_response(
                "MISSING_REQUIRED_COLUMNS",
                f"Không thể chạy phân tích: Tệp {cat_file} đang thiếu các cột bắt buộc sau: {', '.join(missing_cat_cols)}. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
                {"file": cat_file, "missing_columns": missing_cat_cols},
            )

    try:
        units_df = pd.read_csv(base / "units.csv", encoding="utf-8-sig", dtype={"store_id": str})
        items_df = pd.read_csv(base / "items.csv", encoding="utf-8-sig", dtype={"menu_id": str})
        parties_df = pd.read_csv(base / "parties.csv", encoding="utf-8-sig", dtype={"customer_id": str})
        targets_df = pd.read_csv(base / "targets.csv", encoding="utf-8-sig", dtype={"month": str, "store_id": str})
        context_df = pd.read_csv(base / "context.csv", encoding="utf-8-sig", dtype={"month": str, "store_id": str})
        events_df = pd.read_csv(
            base / "events.csv",
            encoding="utf-8-sig",
            dtype={"event_id": str, "record_id": str, "event_type": str, "event_date": str},
        )
    except Exception as exc:
        return _hard_stop_response(
            "CORRUPT_CATALOG_CSV",
            f"Không thể chạy phân tích: Lỗi đọc bảng danh mục/bổ sung ({exc}). Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
        )

    units_df["store_id"] = units_df["store_id"].str.strip().str.upper()
    items_df["menu_id"] = items_df["menu_id"].str.strip().str.upper()
    parties_df["customer_id"] = parties_df["customer_id"].str.strip().str.upper()
    targets_df["store_id"] = targets_df["store_id"].str.strip().str.upper()
    targets_df["month"] = targets_df["month"].str.strip()
    context_df["store_id"] = context_df["store_id"].str.strip().str.upper()
    context_df["month"] = context_df["month"].str.strip()
    events_df["record_id"] = events_df["record_id"].str.strip().str.upper()
    events_df["event_type"] = events_df["event_type"].str.strip().str.upper()

    if not units_df["store_id"].is_unique:
        return _hard_stop_response("DUPLICATE_CATALOG_KEY", "Không thể chạy phân tích: Khóa store_id trong units.csv bị trùng lặp.")
    if not items_df["menu_id"].is_unique:
        return _hard_stop_response("DUPLICATE_CATALOG_KEY", "Không thể chạy phân tích: Khóa menu_id trong items.csv bị trùng lặp.")
    if not parties_df["customer_id"].is_unique:
        return _hard_stop_response("DUPLICATE_CATALOG_KEY", "Không thể chạy phân tích: Khóa customer_id trong parties.csv bị trùng lặp.")
    if targets_df.duplicated(subset=["month", "store_id"]).any():
        return _hard_stop_response("DUPLICATE_CATALOG_KEY", "Không thể chạy phân tích: Khóa (month, store_id) trong targets.csv bị trùng lặp.")
    if context_df.duplicated(subset=["month", "store_id"]).any():
        return _hard_stop_response("DUPLICATE_CATALOG_KEY", "Không thể chạy phân tích: Khóa (month, store_id) trong context.csv bị trùng lặp.")

    valid_stores = set(units_df["store_id"])
    valid_menus = set(items_df["menu_id"])
    valid_customers = set(parties_df["customer_id"])

    # BƯỚC 3: Khảo sát chất lượng TRƯỚC xử lý
    pre_profile = _profile_raw_records(raw_rows, valid_stores, valid_menus, valid_customers)

    # BƯỚC 4: Khử trùng theo record_id sau chuẩn hóa
    grouped_by_id: Dict[str, List[Dict[str, Any]]] = {}
    blank_id_rows: List[Dict[str, Any]] = []
    for rec in raw_rows:
        rid = (rec.get("record_id", "") or "").strip().upper()
        rec["record_id"] = rid
        if not rid:
            blank_id_rows.append(rec)
        else:
            grouped_by_id.setdefault(rid, []).append(rec)

    deduped_candidates: List[Dict[str, Any]] = []
    duplicate_records: List[Dict[str, Any]] = []
    quarantine_records: List[Dict[str, Any]] = []
    conflicting_duplicate_ids: List[str] = []

    for rec in blank_id_rows:
        q_rec = dict(rec)
        q_rec["quarantine_reason"] = "MISSING_RECORD_ID"
        quarantine_records.append(q_rec)

    for rid, group in grouped_by_id.items():
        if len(group) == 1:
            deduped_candidates.append(group[0])
        else:
            signatures = {_normalize_business_tuple(r) for r in group}
            if len(signatures) == 1:
                keeper = group[0]
                deduped_candidates.append(keeper)
                for extra in group[1:]:
                    d_rec = dict(extra)
                    d_rec["duplicate_reason"] = (
                        f"TRUNG_BAN_GHI_{keeper['source_file']}_DONG_{keeper['source_row']}"
                    )
                    duplicate_records.append(d_rec)
            else:
                conflicting_duplicate_ids.append(rid)
                for item in group:
                    q_rec = dict(item)
                    q_rec["quarantine_reason"] = "CONFLICTING_DUPLICATE_RECORD_ID"
                    quarantine_records.append(q_rec)

    # BƯỚC 5: Kiểm tra hợp lệ & chuẩn hóa trên tập sau khử trùng (không tự bù dữ liệu)
    clean_records: List[Dict[str, Any]] = []
    quarantine_reason_counts: Dict[str, int] = {}

    for rec in deduped_candidates:
        reasons: List[str] = []

        store_id = (rec.get("store_id", "") or "")
        menu_id = (rec.get("menu_id", "") or "")
        customer_id = (rec.get("customer_id", "") or "")
        channel = (rec.get("channel", "") or "")
        status = (rec.get("status", "") or "")
        if normalize_case_trim:
            store_id = store_id.strip().upper()
            menu_id = menu_id.strip().upper()
            customer_id = customer_id.strip().upper()
            channel = channel.strip().upper()
            status = status.strip().upper()

        if not store_id:
            reasons.append("MISSING_STORE_ID")
        elif store_id not in valid_stores:
            reasons.append(f"INVALID_FK_STORE_ID({store_id})")

        if not menu_id:
            reasons.append("MISSING_MENU_ID")
        elif menu_id not in valid_menus:
            reasons.append(f"INVALID_FK_MENU_ID({menu_id})")

        if not customer_id:
            reasons.append("MISSING_CUSTOMER_ID")
        elif customer_id not in valid_customers:
            reasons.append(f"INVALID_FK_CUSTOMER_ID({customer_id})")

        parsed_date = _parse_strict_date(rec.get("record_date", ""))
        if parsed_date is None:
            reasons.append(f"INVALID_DATE({rec.get('record_date', '').strip()})")

        if channel not in VALID_CHANNELS:
            reasons.append(f"INVALID_CHANNEL({channel})")

        if status not in VALID_STATUSES:
            reasons.append(f"INVALID_STATUS({status})")

        qty_dec = _parse_decimal(rec.get("quantity", ""))
        qty_int: Optional[int] = None
        if qty_dec is None:
            reasons.append("NON_NUMERIC_QUANTITY")
        elif qty_dec != int(qty_dec):
            reasons.append("NON_INTEGER_QUANTITY")
        elif qty_dec <= 0:
            reasons.append(f"NON_POSITIVE_QUANTITY({qty_dec})")
        else:
            qty_int = int(qty_dec)

        price_dec = _parse_decimal(rec.get("unit_price", ""))
        if price_dec is None:
            reasons.append("NON_NUMERIC_UNIT_PRICE")
        elif price_dec < 0:
            reasons.append(f"NEGATIVE_UNIT_PRICE({price_dec})")

        cost_dec = _parse_decimal(rec.get("unit_cost", ""))
        if cost_dec is None:
            reasons.append("NON_NUMERIC_UNIT_COST")
        elif cost_dec < 0:
            reasons.append(f"NEGATIVE_UNIT_COST({cost_dec})")

        disc_dec = _parse_decimal(rec.get("discount_rate", ""))
        if disc_dec is None:
            reasons.append("NON_NUMERIC_DISCOUNT_RATE")
        elif disc_dec < 0 or disc_dec > 1:
            reasons.append(f"OUT_OF_RANGE_DISCOUNT_RATE({disc_dec})")

        wait_dec = _parse_decimal(rec.get("wait_minutes", ""))
        if wait_dec is None:
            reasons.append("NON_NUMERIC_WAIT_MINUTES")
        elif wait_dec < 0:
            reasons.append(f"NEGATIVE_WAIT_MINUTES({wait_dec})")

        if reasons:
            q_rec = dict(rec)
            q_rec["quarantine_reason"] = "; ".join(reasons)
            quarantine_records.append(q_rec)
            for r_tag in reasons:
                base_tag = r_tag.split("(")[0]
                quarantine_reason_counts[base_tag] = quarantine_reason_counts.get(base_tag, 0) + 1
        else:
            assert qty_int is not None and price_dec is not None and cost_dec is not None and disc_dec is not None and wait_dec is not None and parsed_date is not None
            if status == "COMPLETED":
                rev_vnd = int(
                    (Decimal(qty_int) * price_dec * (Decimal("1") - disc_dec)).quantize(
                        Decimal("1"), rounding=ROUND_HALF_UP
                    )
                )
                cost_vnd = float(Decimal(qty_int) * cost_dec)
                profit_vnd = float(Decimal(rev_vnd) - (Decimal(qty_int) * cost_dec))
                margin = (profit_vnd / rev_vnd) if rev_vnd > 0 else np.nan
            else:
                rev_vnd = 0
                cost_vnd = 0.0
                profit_vnd = 0.0
                margin = np.nan

            clean_records.append(
                {
                    "record_id": rec["record_id"],
                    "record_date": parsed_date,
                    "month": parsed_date[:7],
                    "store_id": store_id,
                    "menu_id": menu_id,
                    "customer_id": customer_id,
                    "channel": channel,
                    "quantity": qty_int,
                    "unit_price": float(price_dec),
                    "unit_cost": float(cost_dec),
                    "discount_rate": float(disc_dec),
                    "status": status,
                    "wait_minutes": float(wait_dec),
                    "revenue": rev_vnd,
                    "gross_cost": cost_vnd,
                    "gross_profit": profit_vnd,
                    "gross_margin": margin,
                    "source_file": rec["source_file"],
                    "source_row": rec["source_row"],
                }
            )

    clean_df = pd.DataFrame(clean_records)
    quarantine_df = pd.DataFrame(quarantine_records)
    duplicates_df = pd.DataFrame(duplicate_records)

    # BƯỚC 5B: Chặn nếu 0 dòng sạch hoặc 0 giao dịch hoàn tất (COMPLETED) -> Không đủ điều kiện tính KPI
    if len(clean_df) == 0:
        return _hard_stop_response(
            "NO_CLEAN_ROWS",
            f"Không thể chạy phân tích: 100% dòng dữ liệu ({total_raw_rows:,} dòng) đều bị cách ly hoặc trùng lặp, không còn dòng dữ liệu sạch nào để lập báo cáo chỉ số. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
            {"total_raw_rows": total_raw_rows, "clean_rows": 0, "quarantine_rows": len(quarantine_df)},
        )

    completed_count = int((clean_df["status"] == "COMPLETED").sum())
    if completed_count == 0:
        return _hard_stop_response(
            "NO_COMPLETED_ORDERS",
            "Không thể chạy phân tích: Dữ liệu sạch không có bất kỳ giao dịch hoàn tất (COMPLETED) nào nên không đủ điều kiện lập báo cáo doanh thu và chỉ số kinh doanh. Hệ thống đã giữ nguyên kết quả hợp lệ trước đó.",
            {"clean_rows": len(clean_df), "completed_orders": 0},
        )

    # BƯỚC 6: Đối soát bắt buộc tổng số dòng đầu vào
    control_total_sum = len(clean_df) + len(quarantine_df) + len(duplicates_df)
    assert total_raw_rows == control_total_sum, (
        f"Lệch đối soát tổng số dòng! raw={total_raw_rows}, "
        f"clean={len(clean_df)} + quarantine={len(quarantine_df)} + duplicates={len(duplicates_df)} = {control_total_sum}"
    )

    # BƯỚC 7: Đánh dấu giá trị ngoại lai hợp lệ (KHÔNG XÓA) theo ngưỡng người dùng cấu hình
    completed_mask = clean_df["status"] == "COMPLETED"
    comp_rev = clean_df.loc[completed_mask, "revenue"]
    rev_q1, rev_q3 = float(comp_rev.quantile(0.25)), float(comp_rev.quantile(0.75))
    rev_iqr = rev_q3 - rev_q1
    rev_upper_fence = (
        float(max_order_revenue_flag)
        if (max_order_revenue_flag is not None and max_order_revenue_flag > 0)
        else (rev_q3 + float(outlier_iqr_multiplier) * rev_iqr)
    )

    comp_qty = clean_df.loc[completed_mask, "quantity"]
    qty_q1, qty_q3 = float(comp_qty.quantile(0.25)), float(comp_qty.quantile(0.75))
    qty_iqr = qty_q3 - qty_q1
    qty_upper_fence = qty_q3 + float(outlier_iqr_multiplier) * qty_iqr

    is_rev_outlier = completed_mask & (clean_df["revenue"] > rev_upper_fence)
    is_qty_outlier = completed_mask & (clean_df["quantity"] > qty_upper_fence)
    is_wait_outlier = (
        completed_mask & (clean_df["wait_minutes"] > float(max_wait_minutes_flag))
        if (max_wait_minutes_flag is not None and max_wait_minutes_flag > 0)
        else pd.Series(False, index=clean_df.index)
    )
    clean_df["is_valid_outlier"] = is_rev_outlier | is_qty_outlier | is_wait_outlier

    def _outlier_note(row_rev_out: bool, row_qty_out: bool) -> str:
        if row_rev_out and row_qty_out:
            return (
                "Giá trị ngoại lai hợp lệ về cả số lượng và doanh thu (> Q3 + 1,5*IQR): "
                "đơn hàng đặt theo nhóm/văn phòng hợp lệ, vượt qua 100% quy tắc khóa ngoại và miền giá trị."
            )
        if row_rev_out:
            return (
                "Giá trị ngoại lai hợp lệ về doanh thu (> Q3 + 1,5*IQR): "
                "món có đơn giá cao kết hợp số lượng lớn, hoàn toàn hợp lệ về nghiệp vụ nên được giữ lại."
            )
        if row_qty_out:
            return (
                "Giá trị ngoại lai hợp lệ về số lượng (> Q3 + 1,5*IQR): "
                "đơn mua số lượng lớn hợp lệ (không đặt ngưỡng trên để tự xóa theo Mục 4.4 từ điển)."
            )
        return ""

    clean_df["outlier_explanation"] = [
        _outlier_note(r_o, q_o) for r_o, q_o in zip(is_rev_outlier, is_qty_outlier)
    ]

    rows_before_join = len(clean_df)
    revenue_before_join = int(clean_df["revenue"].sum())

    # BƯỚC 8: Chống nổ dòng khi nối events.csv và bảng danh mục (hỗ trợ mean / last / min theo Chốt 2)
    agg_mode = event_agg_method if event_agg_method in {"mean", "last", "min"} else "mean"
    events_sorted = events_df.sort_values(["record_id", "event_date", "event_id"])
    score_agg_fn = "mean" if agg_mode == "mean" else ("last" if agg_mode == "last" else "min")
    events_agg = (
        events_sorted.groupby("record_id", as_index=False)
        .agg(
            event_count=("event_id", "count"),
            feedback_event_count=("event_type", lambda s: int((s == "FEEDBACK").sum())),
            event_score_mean=("event_score", score_agg_fn),
        )
    )
    assert events_agg["record_id"].is_unique, "events_agg phải có đúng 1 dòng trên mỗi record_id!"

    enriched_df = clean_df.merge(events_agg, on="record_id", how="left", validate="one_to_one")
    enriched_df["event_count"] = enriched_df["event_count"].fillna(0).astype(int)
    enriched_df["feedback_event_count"] = enriched_df["feedback_event_count"].fillna(0).astype(int)
    enriched_df["has_feedback"] = enriched_df["feedback_event_count"] > 0
    enriched_df["feedback_group"] = np.where(
        enriched_df["has_feedback"], "Có phản hồi", "Chưa có phản hồi (Tách nhóm riêng)"
    )

    enriched_df = enriched_df.merge(units_df, on="store_id", how="left", validate="many_to_one")
    enriched_df = enriched_df.merge(items_df, on="menu_id", how="left", validate="many_to_one")
    enriched_df = enriched_df.merge(parties_df, on="customer_id", how="left", validate="many_to_one")
    enriched_df = enriched_df.merge(
        context_df, on=["month", "store_id"], how="left", validate="many_to_one"
    )

    rows_after_join = len(enriched_df)
    revenue_after_join = int(enriched_df["revenue"].sum())
    assert rows_after_join == rows_before_join
    assert revenue_after_join == revenue_before_join
    assert enriched_df.loc[enriched_df["event_count"] == 0, "event_score_mean"].isna().all()

    # BƯỚC 9: Tổng hợp KPI về cấp (month, store_id) trước khi nối targets.csv
    monthly_store_df = (
        enriched_df.groupby(["month", "store_id"], as_index=False)
        .agg(
            total_orders=("record_id", "count"),
            completed_orders=("status", lambda s: int((s == "COMPLETED").sum())),
            revenue=("revenue", "sum"),
            gross_cost=("gross_cost", "sum"),
            gross_profit=("gross_profit", "sum"),
            feedback_completed_orders=(
                "record_id",
                lambda idx: int(
                    (
                        (enriched_df.loc[idx.index, "status"] == "COMPLETED")
                        & (enriched_df.loc[idx.index, "has_feedback"])
                    ).sum()
                ),
            ),
        )
        .merge(targets_df, on=["month", "store_id"], how="left", validate="one_to_one")
        .merge(context_df, on=["month", "store_id"], how="left", validate="one_to_one")
        .merge(units_df, on="store_id", how="left", validate="many_to_one")
    )
    assert int(monthly_store_df["revenue"].sum()) == revenue_before_join

    # BƯỚC 10: Chỉ ghi tệp đầu ra sau khi vượt qua toàn bộ kiểm tra hợp lệ
    clean_csv_path = out / "clean.csv"
    quarantine_csv_path = out / "quarantine.csv"
    duplicates_csv_path = out / "duplicates.csv"
    monthly_csv_path = out / "monthly_store_summary.csv"
    quality_report_path = out / "quality_report.json"

    enriched_df.to_csv(clean_csv_path, index=False, encoding="utf-8-sig")
    quarantine_df.to_csv(quarantine_csv_path, index=False, encoding="utf-8-sig")
    duplicates_df.to_csv(duplicates_csv_path, index=False, encoding="utf-8-sig")
    monthly_store_df.to_csv(monthly_csv_path, index=False, encoding="utf-8-sig")

    quarantine_rate = len(quarantine_df) / total_raw_rows if total_raw_rows else 0.0
    gate_1_violations: List[str] = []
    if conflicting_duplicate_ids:
        gate_1_violations.append(
            f"Phát hiện {len(conflicting_duplicate_ids)} mã giao dịch trùng nhưng khác nội dung nghiệp vụ."
        )
    if quarantine_rate > 0.15:
        gate_1_violations.append(f"Tỷ lệ cách ly ({quarantine_rate:.2%}) vượt ngưỡng cảnh báo 15%.")

    gate_1 = GateResult(
        gate_id="GATE_1_SCHEMA_AND_CONTROL_TOTAL",
        status="REQUIRES_APPROVAL" if gate_1_violations else "AUTO_PASS",
        metrics={
            "total_raw_rows": total_raw_rows,
            "clean_rows": len(clean_df),
            "quarantine_rows": len(quarantine_df),
            "duplicate_rows": len(duplicates_df),
            "control_total_balanced": total_raw_rows == control_total_sum,
            "quarantine_rate": round(quarantine_rate, 6),
            "conflicting_duplicate_groups": len(conflicting_duplicate_ids),
            "status_distribution_clean": clean_df["status"].value_counts().to_dict(),
        },
        violations=gate_1_violations,
        recommended_action=(
            "Người dùng cần kiểm tra dữ liệu cách ly trước khi tiếp tục."
            if gate_1_violations
            else "Đạt 100% tiêu chí Chốt kiểm tra 1 — Đủ điều kiện chuyển sang bước phân tích khám phá."
        ),
    )

    gate_2 = GateResult(
        gate_id="GATE_2_ANTI_FANOUT_AND_EVENTS",
        status="AUTO_PASS",
        metrics={
            "rows_before_join": rows_before_join,
            "rows_after_join": rows_after_join,
            "revenue_before_join_vnd": revenue_before_join,
            "revenue_after_join_vnd": revenue_after_join,
            "anti_fanout_verified": (
                rows_before_join == rows_after_join and revenue_before_join == revenue_after_join
            ),
            "event_agg_method": agg_mode,
            "missing_feedback_mode": missing_feedback_mode,
            "targets_total_vnd": int(monthly_store_df["revenue_target"].dropna().sum()),
            "orphan_events_excluded": int(len(events_agg) - (enriched_df["event_count"] > 0).sum()),
            "orders_without_events": int((enriched_df["event_count"] == 0).sum()),
        },
        violations=[],
        recommended_action="Đạt 100% tiêu chí chống nổ dòng & gộp sự kiện — Đủ điều kiện tính chỉ số kinh doanh.",
    )

    valid_outliers_count = int(enriched_df["is_valid_outlier"].sum())
    report: Dict[str, Any] = {
        "skill": "skill_1_data_prep",
        "status": "COMPLETED",
        "source_files": per_file_counts,
        "pre_cleaning_profile": pre_profile,
        "post_cleaning_summary": {
            "total_raw_rows": total_raw_rows,
            "clean_rows": len(enriched_df),
            "quarantine_rows": len(quarantine_df),
            "duplicate_rows": len(duplicates_df),
            "control_total_check": f"{total_raw_rows:,} == {len(enriched_df):,} + {len(quarantine_df):,} + {len(duplicates_df):,}",
            "quarantine_reason_breakdown": dict(
                sorted(quarantine_reason_counts.items(), key=lambda x: -x[1])
            ),
            "status_counts_in_clean": enriched_df["status"].value_counts().to_dict(),
            "valid_outliers": {
                "count": valid_outliers_count,
                "revenue_iqr_upper_fence_vnd": round(rev_upper_fence, 2),
                "quantity_iqr_upper_fence": round(qty_upper_fence, 2),
                "policy": "Giữ lại 100% giá trị ngoại lai hợp lệ trong dữ liệu sạch theo Mục 4.4 và gắn cờ đánh dấu.",
            },
            "total_revenue_vnd": revenue_after_join,
            "total_gross_profit_vnd": round(float(enriched_df["gross_profit"].sum()), 2),
        },
        "gate_1": gate_1.__dict__,
        "gate_2": gate_2.__dict__,
        "output_files": {
            "clean_csv": str(clean_csv_path),
            "quarantine_csv": str(quarantine_csv_path),
            "duplicates_csv": str(duplicates_csv_path),
            "monthly_store_summary_csv": str(monthly_csv_path),
            "quality_report_json": str(quality_report_path),
        },
    }

    quality_report_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report
