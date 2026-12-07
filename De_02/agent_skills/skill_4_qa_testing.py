"""
Skill 4: Bộ Kiểm thử Tự động (8 Test Cases) & Kiểm tra Idempotency với replay_batch.csv
Dự án: Mộc Sáng Data Analytics Agent (Đề 02)

Tuân thủ DATA_DICTIONARY.md (Mục 4, 5, 6, 7):
- Thực thi đủ 8 kịch bản kiểm thử bắt buộc (TC01–TC08), trả về bảng kết quả chi tiết:
  Mã Test, Tên kịch bản, Đầu vào mô phỏng/thực tế, Kết quả kỳ vọng, Kết quả thực tế,
  Thời gian chạy (ms), Trạng thái PASS/FAIL.
- Đánh giá Gate 3 (KPI Reconciliation & Statistical Sanity Check).
- Xuất /tmp/outputs/qa_report.json để hiển thị trên Dashboard Next.js.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
import tempfile
import time
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd

from .skill_1_data_prep import (
    DEFAULT_OUTPUT_DIR,
    REQUIRED_COLUMNS,
    VALID_CHANNELS,
    VALID_STATUSES,
    _normalize_business_tuple,
    _parse_decimal,
    _parse_strict_date,
    run_data_prep,
)
from .skill_3_kpi_diagnostic import run_kpi_diagnostic

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@dataclass
class Gate3Result:
    gate_id: str = "GATE_3_KPI_RECONCILIATION_AND_QA"
    status: str = "PENDING"  # AUTO_PASS | REQUIRES_APPROVAL | HARD_STOP
    passed_tests: int = 0
    total_tests: int = 8
    violations: List[str] = field(default_factory=list)
    recommended_action: str = ""


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _apply_replay_batch_to_state(
    state_df: pd.DataFrame,
    replay_path: Path,
    valid_stores: set,
    valid_menus: set,
    valid_customers: set,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Nạp replay_batch.csv vào bản sao trạng thái dữ liệu sạch theo đúng quy tắc chuẩn hóa,
    khử trùng theo record_id (idempotent upsert) và cách ly lỗi của Skill 1.
    """
    existing_ids = set(state_df["record_id"].astype(str).str.strip().str.upper())
    new_valid_rows: List[Dict[str, Any]] = []
    skipped_duplicates = 0
    quarantined = 0

    with open(replay_path, mode="r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for idx, rec in enumerate(reader, start=1):
            rid = (rec.get("record_id", "") or "").strip().upper()
            if not rid:
                quarantined += 1
                continue
            if rid in existing_ids:
                skipped_duplicates += 1
                continue

            store_id = (rec.get("store_id", "") or "").strip().upper()
            menu_id = (rec.get("menu_id", "") or "").strip().upper()
            customer_id = (rec.get("customer_id", "") or "").strip().upper()
            channel = (rec.get("channel", "") or "").strip().upper()
            status = (rec.get("status", "") or "").strip().upper()
            parsed_date = _parse_strict_date(rec.get("record_date", ""))
            qty_dec = _parse_decimal(rec.get("quantity", ""))
            price_dec = _parse_decimal(rec.get("unit_price", ""))
            cost_dec = _parse_decimal(rec.get("unit_cost", ""))
            disc_dec = _parse_decimal(rec.get("discount_rate", ""))
            wait_dec = _parse_decimal(rec.get("wait_minutes", ""))

            valid = (
                store_id in valid_stores
                and menu_id in valid_menus
                and customer_id in valid_customers
                and channel in VALID_CHANNELS
                and status in VALID_STATUSES
                and parsed_date is not None
                and qty_dec is not None
                and qty_dec == int(qty_dec)
                and qty_dec > 0
                and price_dec is not None
                and price_dec >= 0
                and cost_dec is not None
                and cost_dec >= 0
                and disc_dec is not None
                and Decimal("0") <= disc_dec <= Decimal("1")
                and wait_dec is not None
                and wait_dec >= 0
            )
            if not valid:
                quarantined += 1
                continue

            qty_int = int(qty_dec)
            if status == "COMPLETED":
                rev_vnd = int(
                    (Decimal(qty_int) * price_dec * (Decimal("1") - disc_dec)).quantize(
                        Decimal("1"), rounding=ROUND_HALF_UP
                    )
                )
                cost_vnd = float(Decimal(qty_int) * cost_dec)
                profit_vnd = float(Decimal(rev_vnd) - (Decimal(qty_int) * cost_dec))
            else:
                rev_vnd = 0
                cost_vnd = 0.0
                profit_vnd = 0.0

            existing_ids.add(rid)
            new_valid_rows.append(
                {
                    "record_id": rid,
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
                }
            )

    if new_valid_rows:
        updated_df = pd.concat([state_df, pd.DataFrame(new_valid_rows)], ignore_index=True)
    else:
        updated_df = state_df.copy()

    return updated_df, {
        "new_valid_inserted": len(new_valid_rows),
        "skipped_existing_duplicates": skipped_duplicates,
        "quarantined_in_replay": quarantined,
    }


def run_qa_suite(
    data_dir: str | Path = Path("public/Du_lieu/De_02"),
    output_dir: str | Path = DEFAULT_OUTPUT_DIR,
) -> Dict[str, Any]:
    """
    Thực thi toàn bộ 8 test case kiểm thử tự động (Task 5) và đánh giá Gate 3.
    Đảm bảo không làm thay đổi dữ liệu gốc trong `data_dir` hoặc kết quả hợp lệ đã lưu.
    """
    base = Path(data_dir)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    clean_path = out / "clean.csv"
    quarantine_path = out / "quarantine.csv"
    duplicates_path = out / "duplicates.csv"
    monthly_path = out / "monthly_store_summary.csv"
    kpi_report_path = out / "kpi_diagnostic_report.json"

    # Nếu chưa chạy Skill 1 hoặc Skill 3 trước đó thì chạy để có đầy đủ đầu ra
    if not clean_path.exists() or not monthly_path.exists():
        run_data_prep(base, out)
    if not kpi_report_path.exists():
        run_kpi_diagnostic(clean_path, monthly_path, out)

    clean_df = pd.read_csv(clean_path, encoding="utf-8-sig")
    quarantine_df = pd.read_csv(quarantine_path, encoding="utf-8-sig")
    duplicates_df = pd.read_csv(duplicates_path, encoding="utf-8-sig")
    events_df = pd.read_csv(base / "events.csv", encoding="utf-8-sig", dtype={"record_id": str})
    events_df["record_id"] = events_df["record_id"].str.strip().str.upper()
    targets_df = pd.read_csv(base / "targets.csv", encoding="utf-8-sig", dtype={"month": str, "store_id": str})
    kpi_report = json.loads(kpi_report_path.read_text(encoding="utf-8"))

    test_results: List[Dict[str, Any]] = []

    # ------------------------------------------------------------------
    # TEST 1: Chuẩn hóa (Normalization)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    dates_ok = bool(clean_df["record_date"].astype(str).str.match(_ISO_DATE_RE).all())
    upper_cols = ["record_id", "store_id", "menu_id", "customer_id", "channel", "status"]
    whitespace_issues = 0
    case_issues = 0
    for col in upper_cols:
        s = clean_df[col].astype(str)
        whitespace_issues += int((s != s.str.strip()).sum())
        case_issues += int((s != s.str.upper()).sum())
    # Kiểm tra dòng thực tế D02-000006 từ source_B.csv có ngày DD/MM/YYYY = '28/06/2025' -> '2025-06-28'
    sample_dmy = clean_df.loc[clean_df["record_id"] == "D02-000006", "record_date"]
    dmy_converted_ok = (len(sample_dmy) == 1) and (str(sample_dmy.iloc[0]) == "2025-06-28")
    t1_pass = dates_ok and whitespace_issues == 0 and case_issues == 0 and dmy_converted_ok
    t1_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC01",
            "name": "Chuẩn hóa định dạng ngày, chữ hoa mã danh mục & khoảng trắng",
            "input_description": "Toàn bộ 45.120 dòng trong clean.csv (kèm kiểm chứng dòng D02-000006 định dạng DD/MM/YYYY từ source_B.csv).",
            "expected_result": "100% record_date đúng chuẩn YYYY-MM-DD; 0 khoảng trắng thừa; 0 mã/status/channel viết thường; D02-000006 -> 2025-06-28.",
            "actual_result": (
                f"dates_iso_ok={dates_ok}, whitespace_issues={whitespace_issues}, "
                f"case_issues={case_issues}, D02-000006={sample_dmy.iloc[0] if len(sample_dmy) else 'MISSING'}."
            ),
            "duration_ms": t1_ms,
            "status": "PASS" if t1_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 2: Bản lặp (Deduplication)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    clean_unique = bool(clean_df["record_id"].is_unique)
    dup_has_trace = (
        {"source_file", "source_row", "duplicate_reason"}.issubset(set(duplicates_df.columns))
        and duplicates_df["source_file"].notna().all()
        and duplicates_df["source_row"].notna().all()
    )
    dup_count = len(duplicates_df)
    t2_pass = clean_unique and dup_has_trace and dup_count == 480
    t2_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC02",
            "name": "Khử trùng bản ghi lặp & lưu dấu vết nguồn (Deduplication)",
            "input_description": "48.480 dòng thô từ source_A.csv + source_B.csv (có 480 bản ghi xuất lặp).",
            "expected_result": "clean.csv có 100% record_id duy nhất; duplicates.csv tách đúng 480 dòng kèm source_file, source_row, duplicate_reason.",
            "actual_result": f"clean_unique={clean_unique}, duplicates_rows={dup_count}, trace_columns_valid={dup_has_trace}.",
            "duration_ms": t2_ms,
            "status": "PASS" if t2_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 3: Cách ly (Quarantine & Không tự ý điền)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    q_count = len(quarantine_df)
    q_has_trace = (
        {"source_file", "source_row", "quarantine_reason"}.issubset(set(quarantine_df.columns))
        and quarantine_df["quarantine_reason"].notna().all()
    )
    # Kiểm tra các dòng lỗi thực tế tiêu biểu đã bị cách ly và không tự ý điền
    spot_ids = {"D02-000001", "D02-000002", "D02-000003", "D02-000004", "D02-000005"}
    in_q = spot_ids.issubset(set(quarantine_df["record_id"].astype(str)))
    not_in_clean = spot_ids.isdisjoint(set(clean_df["record_id"].astype(str)))
    control_total_ok = (48480 == len(clean_df) + q_count + len(duplicates_df))
    t3_pass = q_has_trace and in_q and not_in_clean and control_total_ok and q_count == 2880
    t3_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC03",
            "name": "Cách ly bản ghi lỗi & không tự điền giá trị (Quarantine)",
            "input_description": "Các dòng lỗi thực tế: D02-000001 (menu UNKNOWN), D02-000002 (qty=0), D02-000003 (price=not_available), D02-000004 (2025-02-30), D02-000005 (discount=1.2).",
            "expected_result": "Toàn bộ 2.880 dòng lỗi vào quarantine.csv kèm dấu vết; không lọt vào clean.csv; Control Total khớp 48.480.",
            "actual_result": f"quarantine_rows={q_count}, spot_checks_in_quarantine={in_q}, excluded_from_clean={not_in_clean}, control_total_ok={control_total_ok}.",
            "duration_ms": t3_ms,
            "status": "PASS" if t3_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 4: Ngoại lai hợp lệ (Valid Outliers)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    outliers_df = clean_df[clean_df["is_valid_outlier"] == True]  # noqa: E712
    outlier_count = len(outliers_df)
    max_rev_outlier = int(outliers_df["revenue"].max()) if outlier_count > 0 else 0
    explanations_ok = bool(outliers_df["outlier_explanation"].astype(str).str.len().gt(10).all())
    t4_pass = outlier_count > 0 and max_rev_outlier > 573750 and explanations_ok
    t4_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC04",
            "name": "Bảo toàn ngoại lai hợp lệ trong clean.csv (Valid Outliers)",
            "input_description": "Các giao dịch COMPLETED hợp lệ có doanh thu > Q3+1.5*IQR (573.750 VNĐ) hoặc số lượng lớn.",
            "expected_result": "Ngoại lai hợp lệ KHÔNG bị xóa, được giữ trong clean.csv với is_valid_outlier=True và giải thích đầy đủ.",
            "actual_result": f"kept_valid_outliers={outlier_count}, max_revenue_vnd={max_rev_outlier:,}, explanations_present={explanations_ok}.",
            "duration_ms": t4_ms,
            "status": "PASS" if t4_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 5: Chống nổ dòng khi nối bảng (Anti-Fanout Join)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    ev_counts = events_df.groupby("record_id").size()
    multi_ev_ids = set(ev_counts[ev_counts >= 2].index)
    clean_multi = clean_df[clean_df["record_id"].isin(multi_ev_ids)]
    sample_multi_id = str(clean_multi.iloc[0]["record_id"])
    raw_ev_rows_for_sample = int(ev_counts[sample_multi_id])
    clean_rows_for_sample = int((clean_df["record_id"] == sample_multi_id).sum())
    no_ev_nan_ok = bool(clean_df.loc[clean_df["event_count"] == 0, "event_score_mean"].isna().all())
    t5_pass = (
        raw_ev_rows_for_sample >= 2
        and clean_rows_for_sample == 1
        and len(clean_df) == 45120
        and no_ev_nan_ok
    )
    t5_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC05",
            "name": "Chống nổ dòng khi gộp và nối events.csv (Anti-Fanout Join)",
            "input_description": f"events.csv (72.148 dòng), kiểm chứng mã {sample_multi_id} có {raw_ev_rows_for_sample} sự kiện và đơn không sự kiện.",
            "expected_result": f"Mã {sample_multi_id} chỉ xuất hiện đúng 1 dòng trong clean.csv; tổng dòng=45.120; đơn không sự kiện có event_score_mean=NaN.",
            "actual_result": f"{sample_multi_id}: events={raw_ev_rows_for_sample} -> clean_rows={clean_rows_for_sample}; total_clean={len(clean_df)}; no_event_score_is_nan={no_ev_nan_ok}.",
            "duration_ms": t5_ms,
            "status": "PASS" if t5_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 6: Đối soát độc lập ít nhất 3 KPI (sai số < 1e-6)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    # Tính độc lập hoàn toàn bằng csv + Decimal (ROUND_HALF_UP) + NumPy thuần (không gọi hàm Skill 3)
    indep_revs: List[int] = []
    indep_profits: List[float] = []
    indep_comp_count = 0
    with open(clean_path, mode="r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            if row["status"] == "COMPLETED":
                indep_comp_count += 1
                q = Decimal(row["quantity"])
                p = Decimal(row["unit_price"])
                c = Decimal(row["unit_cost"])
                d = Decimal(row["discount_rate"])
                r_val = int((q * p * (Decimal("1") - d)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
                g_val = float(Decimal(r_val) - q * c)
                indep_revs.append(r_val)
                indep_profits.append(g_val)

    indep_total_rev = float(np.sum(np.array(indep_revs, dtype=np.int64)))
    indep_total_gp = float(np.sum(np.array(indep_profits, dtype=np.float64)))
    indep_aov = indep_total_rev / indep_comp_count

    kpi_map = {k["kpi_id"]: k["values"]["full_year_2025"]["value"] for k in kpi_report["kpis"]}
    diff_rev = abs(indep_total_rev - float(kpi_map["KPI_1_TOTAL_REVENUE"]))
    diff_gp = abs(indep_total_gp - float(kpi_map["KPI_2_TOTAL_GROSS_PROFIT"]))
    diff_aov = abs(round(indep_aov, 2) - float(kpi_map["KPI_4_AOV"]))
    max_err = max(diff_rev, diff_gp, diff_aov)
    t6_pass = max_err < 1e-6
    t6_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC06",
            "name": "Đối soát độc lập 3 KPI (Doanh thu, Lợi nhuận gộp, AOV)",
            "input_description": "Tính độc lập trên clean.csv bằng Python csv + Decimal(ROUND_HALF_UP) + NumPy thuần, so sánh với Skill 3.",
            "expected_result": "Sai số tuyệt đối trên cả 3 KPI (Doanh thu thuần, Lợi nhuận gộp, AOV) < 1e-6.",
            "actual_result": (
                f"diff_revenue={diff_rev:.2e}, diff_gross_profit={diff_gp:.2e}, "
                f"diff_aov={diff_aov:.2e} (Rev={int(indep_total_rev):,} VNĐ, AOV={indep_aov:,.2f} VNĐ)."
            ),
            "duration_ms": t6_ms,
            "status": "PASS" if t6_pass else "FAIL",
        }
    )

    # ------------------------------------------------------------------
    # TEST 7: Nạp lại lũy đẳng (Idempotency với replay_batch.csv - 2 lần)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    units_df = pd.read_csv(base / "units.csv", encoding="utf-8-sig", dtype={"store_id": str})
    items_df = pd.read_csv(base / "items.csv", encoding="utf-8-sig", dtype={"menu_id": str})
    parties_df = pd.read_csv(base / "parties.csv", encoding="utf-8-sig", dtype={"customer_id": str})
    valid_stores = set(units_df["store_id"].str.strip().str.upper())
    valid_menus = set(items_df["menu_id"].str.strip().str.upper())
    valid_customers = set(parties_df["customer_id"].str.strip().str.upper())

    replay_path = base / "replay_batch.csv"
    state_copy = clean_df[
        [
            "record_id", "record_date", "month", "store_id", "menu_id", "customer_id",
            "channel", "quantity", "unit_price", "unit_cost", "discount_rate",
            "status", "wait_minutes", "revenue", "gross_cost", "gross_profit",
        ]
    ].copy()

    # Lần 1 nạp replay_batch.csv trên bản sao trạng thái
    r1_start = time.perf_counter()
    state_after_run1, stats_run1 = _apply_replay_batch_to_state(
        state_copy, replay_path, valid_stores, valid_menus, valid_customers
    )
    run1_ms = round((time.perf_counter() - r1_start) * 1000.0, 2)
    keys_run1 = set(state_after_run1["record_id"])
    rev_run1 = int(state_after_run1["revenue"].sum())

    # Lần 2 nạp lại replay_batch.csv trên chính bản sao trạng thái sau lần 1
    r2_start = time.perf_counter()
    state_after_run2, stats_run2 = _apply_replay_batch_to_state(
        state_after_run1, replay_path, valid_stores, valid_menus, valid_customers
    )
    run2_ms = round((time.perf_counter() - r2_start) * 1000.0, 2)
    keys_run2 = set(state_after_run2["record_id"])
    rev_run2 = int(state_after_run2["revenue"].sum())

    # Kiểm tra tháng 01/2026 chưa có chỉ tiêu -> không tự điền 0
    jan26_targets = targets_df[targets_df["month"] == "2026-01"]
    jan26_no_target_ok = len(jan26_targets) == 0

    t7_pass = (
        len(keys_run1) == len(keys_run2)
        and keys_run1 == keys_run2
        and rev_run1 == rev_run2
        and stats_run2["new_valid_inserted"] == 0
        and jan26_no_target_ok
    )
    t7_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC07",
            "name": "Nạp lại lũy đẳng 2 lần với replay_batch.csv (Idempotency)",
            "input_description": "Bản sao clean.csv (45.120 dòng) + nạp replay_batch.csv (1.050 dòng: 1.000 mới 01/2026 + 50 đã có) 2 lần liên tiếp.",
            "expected_result": "Lần 1 và Lần 2 tạo cùng tập khóa duy nhất record_id và cùng tổng doanh thu; Lần 2 chèn thêm 0 dòng; 01/2026 không điền target=0.",
            "actual_result": (
                f"Run1: keys={len(keys_run1):,}, rev={rev_run1:,} VNĐ (+{stats_run1['new_valid_inserted']} mới, {run1_ms} ms) | "
                f"Run2: keys={len(keys_run2):,}, rev={rev_run2:,} VNĐ (+{stats_run2['new_valid_inserted']} mới, {run2_ms} ms)."
            ),
            "duration_ms": t7_ms,
            "status": "PASS" if t7_pass else "FAIL",
            "replay_metrics": {
                "run_1_ms": run1_ms,
                "run_2_ms": run2_ms,
                "unique_keys_run_1": len(keys_run1),
                "unique_keys_run_2": len(keys_run2),
                "total_revenue_run_1_vnd": rev_run1,
                "total_revenue_run_2_vnd": rev_run2,
                "run_1_stats": stats_run1,
                "run_2_stats": stats_run2,
            },
        }
    )

    # ------------------------------------------------------------------
    # TEST 8: Thiếu cột bắt buộc (Schema Guard & Rollback/Preserve)
    # ------------------------------------------------------------------
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="mocsang_schema_guard_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        tmp_data = tmp_path / "data"
        tmp_out = tmp_path / "out"
        tmp_data.mkdir()
        tmp_out.mkdir()

        # Sao chép kết quả hợp lệ trước đó vào tmp_out để kiểm tra bảo toàn nguyên vẹn
        prior_clean = tmp_out / "clean.csv"
        shutil.copy2(clean_path, prior_clean)
        hash_before = _sha256_file(prior_clean)

        # Tạo schema_mapping.json và một source_A.csv giả lập bị thiếu cột bắt buộc `record_id`
        shutil.copy2(base / "schema_mapping.json", tmp_data / "schema_mapping.json")
        broken_csv = tmp_data / "source_A.csv"
        broken_cols = [c for c in REQUIRED_COLUMNS if c != "record_id"]
        with open(broken_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(broken_cols)
            writer.writerow(["2025-01-01", "U001", "P001", "C00001", "DINE_IN", "1", "50000", "20000", "0", "COMPLETED", "10"])

        guard_res = run_data_prep(tmp_data, tmp_out, source_files=["source_A.csv"])
        hash_after = _sha256_file(prior_clean)

    hard_stopped = guard_res.get("status") == "HARD_STOP"
    clear_error = "record_id" in str(guard_res.get("error", ""))
    prior_preserved = hash_before == hash_after
    t8_pass = hard_stopped and clear_error and prior_preserved
    t8_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    test_results.append(
        {
            "test_id": "TC08",
            "name": "Chặn thiếu cột bắt buộc & bảo toàn kết quả cũ (Schema Guard)",
            "input_description": "Giả lập source_A.csv bị mất cột bắt buộc `record_id` trên thư mục sandbox đã có sẵn clean.csv hợp lệ.",
            "expected_result": "Agent dừng ngay (HARD_STOP), báo rõ thiếu cột `record_id`, và SHA-256 của clean.csv cũ giữ nguyên 100%.",
            "actual_result": f"status={guard_res.get('status')}, error='{guard_res.get('error')}', prior_file_preserved={prior_preserved}.",
            "duration_ms": t8_ms,
            "status": "PASS" if t8_pass else "FAIL",
        }
    )

    # Tổng hợp Gate 3
    passed = sum(1 for r in test_results if r["status"] == "PASS")
    failed_ids = [r["test_id"] for r in test_results if r["status"] != "PASS"]
    gate_3 = Gate3Result(
        status="AUTO_PASS" if passed == len(test_results) else "REQUIRES_APPROVAL",
        passed_tests=passed,
        total_tests=len(test_results),
        violations=[f"Test case thất bại: {', '.join(failed_ids)}"] if failed_ids else [],
        recommended_action=(
            "Đạt 8/8 kịch bản QA — Agent đủ điều kiện xuất báo cáo & cho phép tải tệp."
            if passed == len(test_results)
            else "Có test case thất bại — dừng xuất báo cáo mới và yêu cầu con người thẩm định."
        ),
    )

    report: Dict[str, Any] = {
        "skill": "skill_4_qa_testing",
        "status": "COMPLETED",
        "summary": {
            "passed": passed,
            "failed": len(test_results) - passed,
            "total": len(test_results),
            "pass_rate_pct": round(passed / len(test_results) * 100.0, 2),
            "total_duration_ms": round(sum(r["duration_ms"] for r in test_results), 2),
        },
        "test_cases": test_results,
        "gate_3": gate_3.__dict__,
        "output_files": {
            "qa_report_json": str(out / "qa_report.json"),
        },
    }

    (out / "qa_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report


if __name__ == "__main__":
    res = run_qa_suite()
    print(json.dumps(res["summary"], ensure_ascii=False, indent=2))
    for tc in res["test_cases"]:
        print(f"{tc['test_id']} [{tc['status']}] ({tc['duration_ms']} ms): {tc['name']}")
        print(f"   -> {tc['actual_result']}")
