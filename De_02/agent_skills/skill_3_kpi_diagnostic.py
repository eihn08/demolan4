"""
Skill 3: Tính 5 KPI Chung + KPI Riêng Mục 5 & Chẩn đoán Phân rã Q3 vs Q4 2025
Dự án: Mộc Sáng Data Analytics Agent (Đề 02)

Tuân thủ tuyệt đối DATA_DICTIONARY.md (Mục 5):
- 5 KPI chung: Doanh thu, Lợi nhuận gộp, Biên lợi nhuận gộp, AOV (giá trị đơn hoàn tất bình quân),
  Tỷ lệ hoàn thành chỉ tiêu (tổng hợp về cấp month + store_id trước khi nối targets.csv).
- KPI riêng Mục 5: Tỷ lệ đơn có phản hồi = Số đơn COMPLETED có >= 1 sự kiện FEEDBACK / Tổng số đơn COMPLETED.
- Trả về metadata đầy đủ cho từng KPI: công thức, đơn vị, cấp dữ liệu, tử số/mẫu số, quy tắc safe_divide,
  giá trị Q3/2025, Q4/2025, toàn kỳ 2025 và ý nghĩa quản trị.
- Phân rã biến động doanh thu Q3 vs Q4/2025 theo 4 chiều không giao nhau (Kênh bán, Nhóm sản phẩm, Vùng,
  Phân khúc) và khẳng định bằng assertion tổng đóng góp các thành phần khớp 100% biến động tổng.
- Phân tích chuyên sâu wait_minutes vs event_score_mean theo từng kênh, kèm tỷ lệ phản hồi và sai số
  chọn mẫu tự nguyện (self-selection bias).
"""

from __future__ import annotations

import json
import math
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

try:
    from scipy import stats as scipy_stats  # type: ignore

    HAS_SCIPY = True
except ImportError:
    HAS_SCIPY = False

DEFAULT_OUTPUT_DIR = Path("/tmp/outputs")
Q3_MONTHS = {"2025-07", "2025-08", "2025-09"}
Q4_MONTHS = {"2025-10", "2025-11", "2025-12"}


def safe_divide(
    numerator: float,
    denominator: float,
    zero_reason: str = "Mẫu số bằng 0 nên trả về NA theo quy ước Mục 5.",
) -> Tuple[Optional[float], Optional[str]]:
    """Chia an toàn: nếu mẫu số == 0 trả về (None, lý do) thay vì Inf/ZeroDivisionError."""
    if denominator == 0 or pd.isna(denominator) or pd.isna(numerator):
        return None, zero_reason
    return float(numerator) / float(denominator), None


def compute_order_revenue_vnd(
    quantity: int,
    unit_price: Decimal | str | float,
    discount_rate: Decimal | str | float,
    status: str,
) -> Decimal:
    """Tính doanh thu giao dịch bằng Decimal với ROUND_HALF_UP theo Mục 5."""
    if status != "COMPLETED":
        return Decimal("0")
    raw = Decimal(str(quantity)) * Decimal(str(unit_price)) * (Decimal("1") - Decimal(str(discount_rate)))
    return raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def _corr_pair(x: np.ndarray, y: np.ndarray) -> Dict[str, Any]:
    """Tính Pearson r và Spearman rho kèm p-value trên mảng hợp lệ."""
    n = len(x)
    if n < 3:
        return {"valid_pairs_count": n, "pearson_r": None, "spearman_rho": None, "spearman_p_value": None}
    if HAS_SCIPY:
        pr, _ = scipy_stats.pearsonr(x, y)
        sr, sp = scipy_stats.spearmanr(x, y)
        return {
            "valid_pairs_count": int(n),
            "pearson_r": round(float(pr), 4),
            "spearman_rho": round(float(sr), 4),
            "spearman_p_value": float(sp),
        }
    pr = float(np.corrcoef(x, y)[0, 1])
    rx = pd.Series(x).rank(method="average").to_numpy(dtype=float)
    ry = pd.Series(y).rank(method="average").to_numpy(dtype=float)
    sr = float(np.corrcoef(rx, ry)[0, 1])
    t_s = sr * math.sqrt((n - 2) / max(1e-15, 1.0 - sr * sr))
    sp = float(math.erfc(abs(t_s) / math.sqrt(2.0)))
    return {
        "valid_pairs_count": int(n),
        "pearson_r": round(pr, 4),
        "spearman_rho": round(sr, 4),
        "spearman_p_value": sp,
    }


def _period_agg(
    orders_df: pd.DataFrame,
    monthly_df: pd.DataFrame,
    months_filter: Optional[set] = None,
) -> Dict[str, Any]:
    """Tính các tử số & mẫu số chuẩn cho một giai đoạn (Q3, Q4 hoặc toàn năm 2025)."""
    od = orders_df if months_filter is None else orders_df[orders_df["month"].isin(months_filter)]
    md = monthly_df if months_filter is None else monthly_df[monthly_df["month"].isin(months_filter)]

    comp = od[od["status"] == "COMPLETED"]
    sum_r = int(od["revenue"].sum())
    sum_g = float(od["gross_profit"].sum())
    cnt_comp = int(len(comp))
    cnt_fb_comp = int(comp["has_feedback"].sum())
    sum_target = float(md["revenue_target"].dropna().sum())

    # Đảm bảo nhất quán giữa bảng chi tiết và bảng tổng hợp tháng–cửa hàng
    assert int(md["revenue"].sum()) == sum_r, "Tổng doanh thu giữa clean.csv và monthly_store_summary.csv bị lệch!"

    margin_val, margin_na = safe_divide(sum_g, sum_r, "Tổng doanh thu = 0 nên biên lợi nhuận = NA.")
    aov_val, aov_na = safe_divide(sum_r, cnt_comp, "Số đơn COMPLETED = 0 nên AOV = NA.")
    att_val, att_na = safe_divide(
        sum_r, sum_target, "Tổng chỉ tiêu doanh thu = 0 hoặc chưa có chỉ tiêu nên tỷ lệ hoàn thành = NA."
    )
    fb_val, fb_na = safe_divide(
        cnt_fb_comp, cnt_comp, "Số đơn COMPLETED = 0 nên tỷ lệ đơn có phản hồi = NA."
    )

    return {
        "sum_r": sum_r,
        "sum_g": round(sum_g, 2),
        "cnt_comp": cnt_comp,
        "cnt_fb_comp": cnt_fb_comp,
        "sum_target": round(sum_target, 2),
        "gross_margin": round(margin_val, 6) if margin_val is not None else None,
        "gross_margin_na_reason": margin_na,
        "aov": round(aov_val, 2) if aov_val is not None else None,
        "aov_na_reason": aov_na,
        "target_attainment": round(att_val, 6) if att_val is not None else None,
        "target_attainment_na_reason": att_na,
        "feedback_response_rate": round(fb_val, 6) if fb_val is not None else None,
        "feedback_response_rate_na_reason": fb_na,
    }


def _build_kpi_card(
    kpi_id: str,
    name_vi: str,
    category: str,
    formula: str,
    unit: str,
    data_level: str,
    numerator_def: str,
    denominator_def: str,
    q3_val: Optional[float],
    q3_num: Optional[float],
    q3_den: Optional[float],
    q4_val: Optional[float],
    q4_num: Optional[float],
    q4_den: Optional[float],
    fy_val: Optional[float],
    fy_num: Optional[float],
    fy_den: Optional[float],
    management_meaning_vi: str,
    is_ratio: bool = False,
) -> Dict[str, Any]:
    """Đóng gói metadata đầy đủ cho một KPI theo yêu cầu báo cáo quản trị."""
    delta = (q4_val - q3_val) if (q3_val is not None and q4_val is not None) else None
    pct_change, pct_na = (
        safe_divide(delta, q3_val, "Giá trị Q3 = 0 nên tỷ lệ thay đổi = NA.")
        if (delta is not None and q3_val is not None)
        else (None, "Thiếu giá trị Q3 hoặc Q4.")
    )

    return {
        "kpi_id": kpi_id,
        "name_vi": name_vi,
        "kpi_group": category,
        "formula": formula,
        "unit": unit,
        "data_level": data_level,
        "numerator_definition": numerator_def,
        "denominator_definition": denominator_def,
        "zero_denominator_rule": "safe_divide(): nếu mẫu số = 0 hoặc thiếu dữ liệu -> trả về NA kèm giải thích, không báo lỗi Inf/ZeroDivisionError.",
        "values": {
            "q3_2025": {
                "value": round(q3_val, 6 if is_ratio else 2) if q3_val is not None else None,
                "display_pct": round(q3_val * 100.0, 2) if (is_ratio and q3_val is not None) else None,
                "numerator": q3_num,
                "denominator": q3_den,
            },
            "q4_2025": {
                "value": round(q4_val, 6 if is_ratio else 2) if q4_val is not None else None,
                "display_pct": round(q4_val * 100.0, 2) if (is_ratio and q4_val is not None) else None,
                "numerator": q4_num,
                "denominator": q4_den,
            },
            "full_year_2025": {
                "value": round(fy_val, 6 if is_ratio else 2) if fy_val is not None else None,
                "display_pct": round(fy_val * 100.0, 2) if (is_ratio and fy_val is not None) else None,
                "numerator": fy_num,
                "denominator": fy_den,
            },
        },
        "q4_vs_q3_change": {
            "delta": round(delta, 6 if is_ratio else 2) if delta is not None else None,
            "delta_pp": round(delta * 100.0, 2) if (is_ratio and delta is not None) else None,
            "pct_change": round(pct_change * 100.0, 2) if pct_change is not None else None,
            "pct_change_na_reason": pct_na,
        },
        "management_meaning_vi": management_meaning_vi,
    }


def _decompose_q3_vs_q4(
    q3_df: pd.DataFrame,
    q4_df: pd.DataFrame,
    dim_col: str,
    total_delta_rev: int,
) -> Dict[str, Any]:
    """Phân rã biến động doanh thu Q4 - Q3 theo một chiều không giao nhau & khẳng định khớp 100%."""
    g3 = q3_df.groupby(dim_col)["revenue"].sum()
    g4 = q4_df.groupby(dim_col)["revenue"].sum()
    keys = sorted(set(g3.index).union(set(g4.index)))

    components: List[Dict[str, Any]] = []
    sum_deltas = 0
    for k in keys:
        r3 = int(g3.get(k, 0))
        r4 = int(g4.get(k, 0))
        d = r4 - r3
        sum_deltas += d
        pct_chg, _ = safe_divide(d, r3)
        contrib_share, _ = safe_divide(d, total_delta_rev)
        components.append(
            {
                "group": str(k),
                "q3_revenue_vnd": r3,
                "q4_revenue_vnd": r4,
                "delta_vnd": d,
                "pct_change": round(pct_chg * 100.0, 2) if pct_chg is not None else None,
                "contribution_to_total_delta_pct": round(contrib_share * 100.0, 2)
                if contrib_share is not None
                else None,
            }
        )

    assert sum_deltas == total_delta_rev, (
        f"Lệch tổng phân rã chiều {dim_col}: sum(components)={sum_deltas} != total_delta={total_delta_rev}"
    )

    components.sort(key=lambda x: x["delta_vnd"], reverse=True)
    return {
        "dimension": dim_col,
        "total_delta_vnd": total_delta_rev,
        "sum_of_component_deltas_vnd": sum_deltas,
        "reconciled_100_pct": sum_deltas == total_delta_rev,
        "components": components,
    }


def run_kpi_diagnostic(
    enriched_orders_path: str | Path = DEFAULT_OUTPUT_DIR / "clean.csv",
    monthly_summary_path: str | Path = DEFAULT_OUTPUT_DIR / "monthly_store_summary.csv",
    output_dir: str | Path = DEFAULT_OUTPUT_DIR,
    deep_discount_threshold: float = 0.15,
    primary_decomp_pair: str = "channel_category",
    reviewer_note: str = "",
) -> Dict[str, Any]:
    """
    Thực thi Skill 3: tính 5 KPI chung + KPI riêng Mục 5, phân rã Q3 vs Q4 2025,
    và phân tích chuyên sâu wait_minutes vs event_score_mean theo từng kênh.
    """
    orders_df = pd.read_csv(enriched_orders_path, encoding="utf-8-sig")
    monthly_df = pd.read_csv(monthly_summary_path, encoding="utf-8-sig")
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    # Đảm bảo cùng phạm vi đơn vị (store_id) khi so sánh Q3 vs Q4
    q3_stores = set(orders_df.loc[orders_df["month"].isin(Q3_MONTHS), "store_id"].unique())
    q4_stores = set(orders_df.loc[orders_df["month"].isin(Q4_MONTHS), "store_id"].unique())
    common_stores = q3_stores.intersection(q4_stores)
    same_store_scope = q3_stores == q4_stores

    q3_orders = orders_df[orders_df["month"].isin(Q3_MONTHS) & orders_df["store_id"].isin(common_stores)]
    q4_orders = orders_df[orders_df["month"].isin(Q4_MONTHS) & orders_df["store_id"].isin(common_stores)]
    q3_monthly = monthly_df[monthly_df["month"].isin(Q3_MONTHS) & monthly_df["store_id"].isin(common_stores)]
    q4_monthly = monthly_df[monthly_df["month"].isin(Q4_MONTHS) & monthly_df["store_id"].isin(common_stores)]

    q3_agg = _period_agg(q3_orders, q3_monthly)
    q4_agg = _period_agg(q4_orders, q4_monthly)
    fy_agg = _period_agg(orders_df, monthly_df)

    # 1. Danh mục 6 KPI (5 KPI chung + 1 KPI riêng Mục 5) kèm metadata đầy đủ
    kpis = [
        _build_kpi_card(
            kpi_id="KPI_1_TOTAL_REVENUE",
            name_vi="Tổng doanh thu ghi nhận",
            category="KPI Chung (Mục 5)",
            formula="SUM(r), với r = ROUND_HALF_UP(quantity * unit_price * (1 - discount_rate)) trên COMPLETED; ngược lại 0",
            unit="VNĐ",
            data_level="Giao dịch (tổng hợp theo kỳ)",
            numerator_def="SUM(revenue) trên toàn bộ đơn hợp lệ (COMPLETED đóng góp r, CANCELLED/RETURNED = 0)",
            denominator_def="Không áp dụng (chỉ tiêu cộng gộp)",
            q3_val=float(q3_agg["sum_r"]),
            q3_num=float(q3_agg["sum_r"]),
            q3_den=None,
            q4_val=float(q4_agg["sum_r"]),
            q4_num=float(q4_agg["sum_r"]),
            q4_den=None,
            fy_val=float(fy_agg["sum_r"]),
            fy_num=float(fy_agg["sum_r"]),
            fy_den=None,
            management_meaning_vi="Đo lường quy mô doanh thu thực nhận sau giảm giá của toàn chuỗi cà phê Mộc Sáng.",
            is_ratio=False,
        ),
        _build_kpi_card(
            kpi_id="KPI_2_TOTAL_GROSS_PROFIT",
            name_vi="Tổng lợi nhuận gộp",
            category="KPI Chung (Mục 5)",
            formula="SUM(g), với g = r - c và c = quantity * unit_cost trên COMPLETED; ngược lại 0",
            unit="VNĐ",
            data_level="Giao dịch (tổng hợp theo kỳ)",
            numerator_def="SUM(gross_profit) = SUM(r - c)",
            denominator_def="Không áp dụng (chỉ tiêu cộng gộp)",
            q3_val=q3_agg["sum_g"],
            q3_num=q3_agg["sum_g"],
            q3_den=None,
            q4_val=q4_agg["sum_g"],
            q4_num=q4_agg["sum_g"],
            q4_den=None,
            fy_val=fy_agg["sum_g"],
            fy_num=fy_agg["sum_g"],
            fy_den=None,
            management_meaning_vi="Phản ánh phần giá trị tạo ra sau khi trừ giá vốn trực tiếp nguyên vật liệu (chưa trừ chi phí cố định).",
            is_ratio=False,
        ),
        _build_kpi_card(
            kpi_id="KPI_3_GROSS_MARGIN",
            name_vi="Biên lợi nhuận gộp",
            category="KPI Chung (Mục 5)",
            formula="SUM(g) / SUM(r) (tỷ lệ của tổng, tuyệt đối không lấy trung bình các biên từng đơn)",
            unit="Tỷ lệ (%)",
            data_level="Tổng hợp theo kỳ",
            numerator_def="Tổng lợi nhuận gộp SUM(g)",
            denominator_def="Tổng doanh thu SUM(r)",
            q3_val=q3_agg["gross_margin"],
            q3_num=q3_agg["sum_g"],
            q3_den=float(q3_agg["sum_r"]),
            q4_val=q4_agg["gross_margin"],
            q4_num=q4_agg["sum_g"],
            q4_den=float(q4_agg["sum_r"]),
            fy_val=fy_agg["gross_margin"],
            fy_num=fy_agg["sum_g"],
            fy_den=float(fy_agg["sum_r"]),
            management_meaning_vi="Đánh giá hiệu quả định giá, kiểm soát chiết khấu và cơ cấu món bán ra trên mỗi đồng doanh thu.",
            is_ratio=True,
        ),
        _build_kpi_card(
            kpi_id="KPI_4_AOV",
            name_vi="Giá trị giao dịch hoàn tất bình quân (AOV)",
            category="KPI Chung (Mục 5)",
            formula="SUM(r) / COUNT(COMPLETED)",
            unit="VNĐ/đơn",
            data_level="Giao dịch COMPLETED",
            numerator_def="Tổng doanh thu ghi nhận SUM(r)",
            denominator_def="Tổng số giao dịch COMPLETED",
            q3_val=q3_agg["aov"],
            q3_num=float(q3_agg["sum_r"]),
            q3_den=float(q3_agg["cnt_comp"]),
            q4_val=q4_agg["aov"],
            q4_num=float(q4_agg["sum_r"]),
            q4_den=float(q4_agg["cnt_comp"]),
            fy_val=fy_agg["aov"],
            fy_num=float(fy_agg["sum_r"]),
            fy_den=float(fy_agg["cnt_comp"]),
            management_meaning_vi="Theo dõi quy mô giỏ hàng trung bình (số lượng món, mức giá, mức chiết khấu) trên mỗi đơn thành công.",
            is_ratio=False,
        ),
        _build_kpi_card(
            kpi_id="KPI_5_TARGET_ATTAINMENT",
            name_vi="Tỷ lệ hoàn thành chỉ tiêu doanh thu",
            category="KPI Chung (Mục 5)",
            formula="SUM(r) / SUM(revenue_target) sau khi gộp về cùng cấp (month, store_id)",
            unit="Tỷ lệ (%)",
            data_level="Tháng – Cửa hàng (month, store_id)",
            numerator_def="Tổng doanh thu ghi nhận SUM(r) tại cấp (month, store_id)",
            denominator_def="Tổng chỉ tiêu doanh thu SUM(revenue_target) tại cùng cấp (month, store_id)",
            q3_val=q3_agg["target_attainment"],
            q3_num=float(q3_agg["sum_r"]),
            q3_den=q3_agg["sum_target"],
            q4_val=q4_agg["target_attainment"],
            q4_num=float(q4_agg["sum_r"]),
            q4_den=q4_agg["sum_target"],
            fy_val=fy_agg["target_attainment"],
            fy_num=float(fy_agg["sum_r"]),
            fy_den=fy_agg["sum_target"],
            management_meaning_vi="Đo mức độ đạt kế hoạch kinh doanh của chuỗi và từng cửa hàng; tháng chưa có chỉ tiêu trả về NA.",
            is_ratio=True,
        ),
        _build_kpi_card(
            kpi_id="KPI_6_FEEDBACK_RESPONSE_RATE",
            name_vi="Tỷ lệ đơn có phản hồi (KPI Riêng Mục 5)",
            category="KPI Riêng Đề 02 (Mục 5)",
            formula="COUNT(đơn COMPLETED có >= 1 sự kiện FEEDBACK) / COUNT(đơn COMPLETED)",
            unit="Tỷ lệ (%)",
            data_level="Giao dịch COMPLETED nối với events.csv đã tổng hợp theo record_id",
            numerator_def="Số đơn COMPLETED có ít nhất một sự kiện FEEDBACK",
            denominator_def="Tổng số đơn COMPLETED",
            q3_val=q3_agg["feedback_response_rate"],
            q3_num=float(q3_agg["cnt_fb_comp"]),
            q3_den=float(q3_agg["cnt_comp"]),
            q4_val=q4_agg["feedback_response_rate"],
            q4_num=float(q4_agg["cnt_fb_comp"]),
            q4_den=float(q4_agg["cnt_comp"]),
            fy_val=fy_agg["feedback_response_rate"],
            fy_num=float(fy_agg["cnt_fb_comp"]),
            fy_den=float(fy_agg["cnt_comp"]),
            management_meaning_vi="Đo mức độ tương tác phản hồi của khách hàng sau mua; đồng thời cảnh báo mức độ đại diện của dữ liệu đánh giá chất lượng dịch vụ.",
            is_ratio=True,
        ),
    ]

    # 2. Phân rã biến động doanh thu Q3 vs Q4 2025 theo 4 chiều độc lập (khớp tổng 100%)
    total_delta_rev = q4_agg["sum_r"] - q3_agg["sum_r"]
    total_pct_rev, _ = safe_divide(total_delta_rev, q3_agg["sum_r"])

    decompositions = {
        "by_channel": _decompose_q3_vs_q4(q3_orders, q4_orders, "channel", total_delta_rev),
        "by_category": _decompose_q3_vs_q4(q3_orders, q4_orders, "category", total_delta_rev),
        "by_region": _decompose_q3_vs_q4(q3_orders, q4_orders, "region", total_delta_rev),
        "by_segment": _decompose_q3_vs_q4(q3_orders, q4_orders, "segment", total_delta_rev),
    }

    # Bổ sung bối cảnh context.csv (promo_index, operating_days) Q3 vs Q4
    context_comparison = {
        "q3_avg_promo_index": round(float(q3_monthly["promo_index"].mean()), 2),
        "q4_avg_promo_index": round(float(q4_monthly["promo_index"].mean()), 2),
        "q3_total_operating_days": int(q3_monthly["operating_days"].sum()),
        "q4_total_operating_days": int(q4_monthly["operating_days"].sum()),
        "note_vi": "promo_index là chỉ số bối cảnh cường độ khuyến mại (0–10), không phải tỷ lệ giảm giá trực tiếp.",
    }

    # 3. Phân tích chuyên sâu wait_minutes vs event_score_mean theo từng kênh & Self-Selection Bias
    comp_all = orders_df[orders_df["status"] == "COMPLETED"].copy()
    channel_deep_dive: List[Dict[str, Any]] = []
    for ch in ["DINE_IN", "TAKEAWAY", "DELIVERY"]:
        sub = comp_all[comp_all["channel"] == ch]
        sub_fb = sub[sub["has_feedback"] == True]  # noqa: E712
        sub_no_fb = sub[sub["has_feedback"] == False]  # noqa: E712
        pairs = sub.dropna(subset=["wait_minutes", "event_score_mean"])
        corr_ch = _corr_pair(
            pairs["wait_minutes"].to_numpy(dtype=float),
            pairs["event_score_mean"].to_numpy(dtype=float),
        )
        fb_rate, _ = safe_divide(len(sub_fb), len(sub))
        wait_fb_mean = float(sub_fb["wait_minutes"].mean()) if len(sub_fb) else None
        wait_no_fb_mean = float(sub_no_fb["wait_minutes"].mean()) if len(sub_no_fb) else None

        channel_deep_dive.append(
            {
                "channel": ch,
                "completed_orders": int(len(sub)),
                "orders_with_feedback": int(len(sub_fb)),
                "orders_without_feedback": int(len(sub_no_fb)),
                "feedback_response_rate_pct": round(fb_rate * 100.0, 2) if fb_rate is not None else None,
                "avg_wait_minutes_all": round(float(sub["wait_minutes"].mean()), 2),
                "median_wait_minutes_all": round(float(sub["wait_minutes"].median()), 2),
                "avg_wait_minutes_with_feedback": round(wait_fb_mean, 2) if wait_fb_mean is not None else None,
                "avg_wait_minutes_without_feedback": round(wait_no_fb_mean, 2) if wait_no_fb_mean is not None else None,
                "wait_gap_feedback_vs_no_feedback_min": round(wait_fb_mean - wait_no_fb_mean, 2)
                if (wait_fb_mean is not None and wait_no_fb_mean is not None)
                else None,
                "avg_event_score_mean": round(float(pairs["event_score_mean"].mean()), 4)
                if len(pairs)
                else None,
                "correlation": corr_ch,
            }
        )

    overall_fb_rate = (fy_agg["feedback_response_rate"] or 0.0) * 100.0
    self_selection_bias_note = {
        "overall_feedback_rate_pct": round(overall_fb_rate, 2),
        "unobserved_orders_pct": round(100.0 - overall_fb_rate, 2),
        "explanation_vi": (
            f"Chỉ khoảng {overall_fb_rate:.2f}% đơn COMPLETED để lại phản hồi (còn lại {100.0 - overall_fb_rate:.2f}% "
            "không có sự kiện FEEDBACK). Dữ liệu điểm phản hồi chịu ảnh hưởng của sai số chọn mẫu tự nguyện "
            "(self-selection bias): khách hàng có trải nghiệm cực đoan (chờ rất lâu hoặc rất hài lòng) thường có xu hướng "
            "để lại đánh giá khác với nhóm im lặng. Do đó, cần đối chiếu chênh lệch thời gian chờ giữa nhóm có phản hồi "
            "và không có phản hồi ở từng kênh, đồng thời không dùng event_score để đánh giá cá nhân nhân viên theo Mục 3."
        ),
    }

    # Phân tích nhóm đơn giảm giá sâu theo ngưỡng người kiểm duyệt chọn tại Chốt 3
    comp_deep = comp_all[comp_all["discount_rate"] >= deep_discount_threshold]
    comp_normal = comp_all[comp_all["discount_rate"] < deep_discount_threshold]
    deep_margin = (
        float(comp_deep["gross_profit"].sum()) / float(comp_deep["revenue"].sum()) * 100.0
        if len(comp_deep) > 0 and float(comp_deep["revenue"].sum()) > 0
        else None
    )
    normal_margin = (
        float(comp_normal["gross_profit"].sum()) / float(comp_normal["revenue"].sum()) * 100.0
        if len(comp_normal) > 0 and float(comp_normal["revenue"].sum()) > 0
        else None
    )

    # Tính chỉ số nguyên nhân Q3 vs Q4 theo kênh (chiết khấu & thời gian chờ) để dẫn chứng 100% số liệu thật
    q3_comp = q3_orders[q3_orders["status"] == "COMPLETED"]
    q4_comp = q4_orders[q4_orders["status"] == "COMPLETED"]
    q3_q4_channel_drivers: Dict[str, Dict[str, Any]] = {}
    for ch in ["DINE_IN", "TAKEAWAY", "DELIVERY"]:
        s3 = q3_comp[q3_comp["channel"] == ch]
        s4 = q4_comp[q4_comp["channel"] == ch]
        q3_q4_channel_drivers[ch] = {
            "q3_revenue_vnd": int(s3["revenue"].sum()),
            "q4_revenue_vnd": int(s4["revenue"].sum()),
            "delta_revenue_vnd": int(s4["revenue"].sum() - s3["revenue"].sum()),
            "q3_avg_discount_pct": round(float(s3["discount_rate"].mean() * 100.0), 2) if len(s3) else 0.0,
            "q4_avg_discount_pct": round(float(s4["discount_rate"].mean() * 100.0), 2) if len(s4) else 0.0,
            "q3_avg_wait_min": round(float(s3["wait_minutes"].mean()), 2) if len(s3) else 0.0,
            "q4_avg_wait_min": round(float(s4["wait_minutes"].mean()), 2) if len(s4) else 0.0,
        }

    q3_deep_share = round(float((q3_comp["discount_rate"] >= deep_discount_threshold).mean() * 100.0), 2) if len(q3_comp) else 0.0
    q4_deep_share = round(float((q4_comp["discount_rate"] >= deep_discount_threshold).mean() * 100.0), 2) if len(q4_comp) else 0.0

    report: Dict[str, Any] = {
        "skill": "skill_3_kpi_diagnostic",
        "status": "COMPLETED",
        "applied_settings": {
            "deep_discount_threshold_pct": int(round(deep_discount_threshold * 100)),
            "deep_discount_orders": int(len(comp_deep)),
            "deep_discount_margin_pct": round(deep_margin, 2) if deep_margin is not None else None,
            "normal_discount_margin_pct": round(normal_margin, 2) if normal_margin is not None else None,
            "q3_deep_discount_share_pct": q3_deep_share,
            "q4_deep_discount_share_pct": q4_deep_share,
            "q3_avg_discount_pct": round(float(q3_comp["discount_rate"].mean() * 100.0), 2) if len(q3_comp) else 0.0,
            "q4_avg_discount_pct": round(float(q4_comp["discount_rate"].mean() * 100.0), 2) if len(q4_comp) else 0.0,
            "q3_q4_channel_drivers": q3_q4_channel_drivers,
            "primary_decomp_pair": primary_decomp_pair,
            "reviewer_note": reviewer_note.strip(),
        },
        "scope_verification": {
            "q3_store_count": len(q3_stores),
            "q4_store_count": len(q4_stores),
            "common_store_count": len(common_stores),
            "same_store_scope_verified": same_store_scope,
            "note_vi": "So sánh Q3 (07–09/2025) và Q4 (10–12/2025) trên cùng phạm vi 30 cửa hàng; không cộng đóng góp hai chiều khác nhau thành một tổng.",
        },
        "kpis": kpis,
        "q3_vs_q4_revenue_diagnostic": {
            "q3_revenue_vnd": q3_agg["sum_r"],
            "q4_revenue_vnd": q4_agg["sum_r"],
            "total_delta_vnd": total_delta_rev,
            "total_pct_change": round(total_pct_rev * 100.0, 2) if total_pct_rev is not None else None,
            "decompositions": decompositions,
            "context_comparison": context_comparison,
        },
        "wait_time_vs_feedback_by_channel": {
            "channels": channel_deep_dive,
            "self_selection_bias": self_selection_bias_note,
        },
        "output_files": {
            "kpi_diagnostic_report_json": str(out / "kpi_diagnostic_report.json"),
        },
    }

    (out / "kpi_diagnostic_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report


if __name__ == "__main__":
    res = run_kpi_diagnostic()
    print("Total Q3 vs Q4 delta (VND):", res["q3_vs_q4_revenue_diagnostic"]["total_delta_vnd"])
    for k in res["kpis"]:
        print(k["kpi_id"], "-> FY2025:", k["values"]["full_year_2025"]["value"])
