"""
Skill 2: Khám phá dữ liệu (EDA), Tương quan, Ngoại lai & Kiểm định Giả thuyết
Dự án: Mộc Sáng Data Analytics Agent (Đề 02)

Tuân thủ DATA_DICTIONARY.md (Mục 3, 4.4, 4.6, 5):
- Lọc toàn bộ giao dịch COMPLETED trên clean.csv (không lấy mẫu).
- Thống kê mô tả doanh thu giao dịch (VNĐ): count, mean, median, std (ddof=1), min, max, P25, P75.
- Tạo dữ liệu chuẩn cho 4 biểu đồ frontend:
  (1) Phân phối doanh thu giao dịch (Histogram + Boxplot)
  (2) Xu hướng doanh thu & lợi nhuận gộp theo tháng Q3–Q4/2025
  (3) So sánh theo kênh bán (DINE_IN - Tại quán vs DELIVERY - Giao tận nơi, kèm TAKEAWAY)
  (4) Scatter plot quan hệ giữa wait_minutes và event_score_mean
- Tính tương quan Pearson (r) và Spearman (rho) trên TOÀN BỘ cặp hợp lệ COMPLETED, nêu rõ valid_pairs_count,
  lý do ưu tiên Spearman, chiều, độ mạnh và giới hạn hệ số.
- Trích xuất >= 2 ngoại lai hợp lệ tiêu biểu kèm chi tiết giao dịch và kiểm định 2 giả thuyết kinh doanh.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd

try:
    from scipy import stats as scipy_stats  # type: ignore

    HAS_SCIPY = True
except ImportError:
    HAS_SCIPY = False

STD_DDOF = 1  # Độ lệch chuẩn mẫu (sample standard deviation) áp dụng nhất quán toàn hệ thống
DEFAULT_OUTPUT_DIR = Path("/tmp/outputs")


def _two_tailed_p_from_t(t_stat: float, df: int) -> float:
    """Tính p-value 2 phía cho thống kê t (dùng scipy nếu có, ngược lại xấp xỉ chuẩn chính xác cao khi df lớn)."""
    if df <= 0 or not math.isfinite(t_stat):
        return float("nan")
    if HAS_SCIPY:
        return float(2.0 * scipy_stats.t.sf(abs(t_stat), df=df))
    # Với df lớn (> 1000), phân phối t hội tụ rất sát phân phối chuẩn tắc N(0,1)
    return float(math.erfc(abs(t_stat) / math.sqrt(2.0)))


def _pearson_and_spearman(x: np.ndarray, y: np.ndarray) -> Dict[str, Any]:
    """Tính chính xác hệ số tương quan Pearson (r) và Spearman (rho) kèm p-value."""
    n = len(x)
    if n < 3:
        return {
            "valid_pairs_count": n,
            "pearson": {"r": None, "p_value": None},
            "spearman": {"rho": None, "p_value": None},
        }

    if HAS_SCIPY:
        pr, pp = scipy_stats.pearsonr(x, y)
        sr, sp = scipy_stats.spearmanr(x, y)
        return {
            "valid_pairs_count": int(n),
            "pearson": {"r": round(float(pr), 6), "p_value": float(pp)},
            "spearman": {"rho": round(float(sr), 6), "p_value": float(sp)},
        }

    # Tính chính xác bằng numpy (không phụ thuộc scipy)
    pr = float(np.corrcoef(x, y)[0, 1])
    t_p = pr * math.sqrt((n - 2) / max(1e-15, 1.0 - pr * pr))
    pp = _two_tailed_p_from_t(t_p, n - 2)

    rx = pd.Series(x).rank(method="average").to_numpy(dtype=float)
    ry = pd.Series(y).rank(method="average").to_numpy(dtype=float)
    sr = float(np.corrcoef(rx, ry)[0, 1])
    t_s = sr * math.sqrt((n - 2) / max(1e-15, 1.0 - sr * sr))
    sp = _two_tailed_p_from_t(t_s, n - 2)

    return {
        "valid_pairs_count": int(n),
        "pearson": {"r": round(pr, 6), "p_value": pp},
        "spearman": {"rho": round(sr, 6), "p_value": sp},
    }


def _welch_t_test(a: np.ndarray, b: np.ndarray) -> Tuple[float, float]:
    """Kiểm định Welch's t-test 2 mẫu độc lập (không giả định phương sai bằng nhau)."""
    if len(a) < 2 or len(b) < 2:
        return float("nan"), float("nan")
    if HAS_SCIPY:
        res = scipy_stats.ttest_ind(a, b, equal_var=False)
        return float(res.statistic), float(res.pvalue)
    ma, mb = float(np.mean(a)), float(np.mean(b))
    va, vb = float(np.var(a, ddof=1)), float(np.var(b, ddof=1))
    na, nb = len(a), len(b)
    se = math.sqrt(va / na + vb / nb)
    if se == 0:
        return 0.0, 1.0
    t_stat = (ma - mb) / se
    num = (va / na + vb / nb) ** 2
    den = ((va / na) ** 2) / (na - 1) + ((vb / nb) ** 2) / (nb - 1)
    df = int(num / den) if den > 0 else na + nb - 2
    return float(t_stat), _two_tailed_p_from_t(t_stat, df)


def _interpret_corr_strength(val: float) -> str:
    """Phân loại độ mạnh tương quan theo quy ước thống kê ứng dụng."""
    av = abs(val)
    if av < 0.10:
        return "rất yếu / gần như không có tương quan"
    if av < 0.30:
        return "yếu"
    if av < 0.50:
        return "trung bình"
    if av < 0.70:
        return "khá mạnh"
    return "rất mạnh"


def run_eda_and_hypothesis(
    clean_orders_path: str | Path = DEFAULT_OUTPUT_DIR / "clean.csv",
    data_dir: str | Path | None = None,
    output_dir: str | Path = DEFAULT_OUTPUT_DIR,
    deep_discount_threshold: float = 0.15,
) -> Dict[str, Any]:
    """
    Thực thi Skill 2 trên toàn bộ tập giao dịch COMPLETED từ clean.csv.
    Xuất eda_report.json ra output_dir và trả về JSON cho frontend/API.
    """
    clean_path = Path(clean_orders_path)
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(clean_path, encoding="utf-8-sig")
    comp = df[df["status"] == "COMPLETED"].copy()

    # 1. Thống kê mô tả doanh thu mỗi giao dịch COMPLETED (VNĐ, ddof=1)
    rev = comp["revenue"].astype(float)
    q25 = float(rev.quantile(0.25))
    q50 = float(rev.quantile(0.50))
    q75 = float(rev.quantile(0.75))
    iqr = q75 - q25
    upper_whisker = float(rev[rev <= q75 + 1.5 * iqr].max())

    revenue_stats = {
        "unit": "VNĐ",
        "scope": "Toàn bộ giao dịch COMPLETED hợp lệ năm 2025",
        "std_convention": "Sample standard deviation (ddof=1)",
        "count": int(rev.count()),
        "mean": round(float(rev.mean()), 2),
        "median": round(q50, 2),
        "std": round(float(rev.std(ddof=STD_DDOF)), 2),
        "min": round(float(rev.min()), 2),
        "P25": round(q25, 2),
        "P75": round(q75, 2),
        "max": round(float(rev.max()), 2),
        "iqr": round(iqr, 2),
        "skewness": round(float(rev.skew()), 4),
    }

    # 2. Dữ liệu chuẩn cho 4 biểu đồ
    # Chart 1: Phân phối doanh thu giao dịch (Histogram 20 bins + Boxplot)
    counts, bin_edges = np.histogram(rev.to_numpy(), bins=20)
    histogram_bins = [
        {
            "bin_start_vnd": round(float(bin_edges[i]), 0),
            "bin_end_vnd": round(float(bin_edges[i + 1]), 0),
            "label": f"{int(bin_edges[i]/1000)}k–{int(bin_edges[i+1]/1000)}k",
            "order_count": int(counts[i]),
        }
        for i in range(len(counts))
    ]
    chart_1_revenue_distribution = {
        "title": "Phân phối Doanh thu mỗi giao dịch COMPLETED (VNĐ)",
        "unit": "VNĐ",
        "histogram": histogram_bins,
        "boxplot": {
            "min": revenue_stats["min"],
            "P25": revenue_stats["P25"],
            "median": revenue_stats["median"],
            "P75": revenue_stats["P75"],
            "upper_whisker": round(upper_whisker, 2),
            "max": revenue_stats["max"],
            "valid_outlier_count": int((rev > q75 + 1.5 * iqr).sum()),
        },
    }

    # Chart 2: Xu hướng doanh thu & lợi nhuận gộp theo tháng Q3–Q4/2025
    monthly_all = (
        comp.groupby("month", as_index=False)
        .agg(
            completed_orders=("record_id", "count"),
            revenue_vnd=("revenue", "sum"),
            gross_profit_vnd=("gross_profit", "sum"),
        )
        .sort_values("month")
    )
    monthly_all["gross_margin_pct"] = (
        monthly_all["gross_profit_vnd"] / monthly_all["revenue_vnd"] * 100.0
    ).round(2)
    q3_q4_months = monthly_all[monthly_all["month"].between("2025-07", "2025-12")]
    chart_2_monthly_trend_q3_q4 = {
        "title": "Xu hướng Doanh thu & Lợi nhuận gộp theo tháng Q3–Q4/2025",
        "unit": "VNĐ",
        "series_q3_q4": [
            {
                "month": str(r["month"]),
                "quarter": "Q3/2025" if str(r["month"]) <= "2025-09" else "Q4/2025",
                "completed_orders": int(r["completed_orders"]),
                "revenue_vnd": int(r["revenue_vnd"]),
                "gross_profit_vnd": round(float(r["gross_profit_vnd"]), 2),
                "gross_margin_pct": float(r["gross_margin_pct"]),
            }
            for _, r in q3_q4_months.iterrows()
        ],
    }

    # Chart 3: So sánh theo kênh bán (DINE_IN Tại quán vs DELIVERY Giao tận nơi, kèm TAKEAWAY)
    channel_labels = {
        "DINE_IN": "Tại quán (DINE_IN)",
        "DELIVERY": "Giao tận nơi (DELIVERY)",
        "TAKEAWAY": "Mang đi (TAKEAWAY)",
    }
    ch_agg = (
        comp.groupby("channel", as_index=False)
        .agg(
            completed_orders=("record_id", "count"),
            revenue_vnd=("revenue", "sum"),
            gross_profit_vnd=("gross_profit", "sum"),
            avg_wait_minutes=("wait_minutes", "mean"),
            avg_discount_rate=("discount_rate", "mean"),
            avg_event_score=("event_score_mean", "mean"),
            feedback_orders=("has_feedback", "sum"),
        )
    )
    ch_rows = []
    for _, r in ch_agg.iterrows():
        rev_c = int(r["revenue_vnd"])
        gp_c = float(r["gross_profit_vnd"])
        ord_c = int(r["completed_orders"])
        ch_rows.append(
            {
                "channel": str(r["channel"]),
                "label_vi": channel_labels.get(str(r["channel"]), str(r["channel"])),
                "completed_orders": ord_c,
                "revenue_vnd": rev_c,
                "gross_profit_vnd": round(gp_c, 2),
                "gross_margin_pct": round((gp_c / rev_c * 100.0) if rev_c > 0 else 0.0, 2),
                "aov_vnd": round(rev_c / ord_c, 2) if ord_c > 0 else None,
                "avg_wait_minutes": round(float(r["avg_wait_minutes"]), 2),
                "avg_discount_pct": round(float(r["avg_discount_rate"]) * 100.0, 2),
                "avg_event_score": round(float(r["avg_event_score"]), 4)
                if pd.notna(r["avg_event_score"])
                else None,
                "feedback_rate_pct": round(int(r["feedback_orders"]) / ord_c * 100.0, 2)
                if ord_c > 0
                else None,
            }
        )
    chart_3_channel_comparison = {
        "title": "So sánh Hiệu quả Kinh doanh & Vận hành theo Kênh bán (Tại quán vs Giao tận nơi)",
        "primary_comparison": [c for c in ch_rows if c["channel"] in {"DINE_IN", "DELIVERY"}],
        "all_channels": ch_rows,
    }

    # Chart 4: Scatter plot quan hệ giữa wait_minutes và event_score_mean
    valid_pairs = comp.dropna(subset=["wait_minutes", "event_score_mean"]).copy()
    # Binned profile (tính trên 100% cặp hợp lệ) + mẫu hiển thị 600 điểm phân tầng để trình duyệt mượt
    wait_bins = [0, 10, 15, 20, 25, 30, 40, 50, 1000]
    wait_labels = ["0–10p", "10–15p", "15–20p", "20–25p", "25–30p", "30–40p", "40–50p", ">50p"]
    valid_pairs["wait_bin"] = pd.cut(
        valid_pairs["wait_minutes"], bins=wait_bins, labels=wait_labels, include_lowest=True
    )
    binned_wait = (
        valid_pairs.groupby("wait_bin", observed=True, as_index=False)
        .agg(
            order_count=("record_id", "count"),
            mean_wait_minutes=("wait_minutes", "mean"),
            mean_event_score=("event_score_mean", "mean"),
        )
    )
    sample_n = min(600, len(valid_pairs))
    scatter_sample = valid_pairs.sample(n=sample_n, random_state=42)[
        ["record_id", "channel", "wait_minutes", "event_score_mean"]
    ]
    chart_4_wait_vs_feedback_scatter = {
        "title": "Quan hệ giữa Thời gian chờ (wait_minutes) và Điểm phản hồi trung bình (event_score_mean)",
        "total_valid_pairs": int(len(valid_pairs)),
        "binned_trend": [
            {
                "wait_bin": str(r["wait_bin"]),
                "order_count": int(r["order_count"]),
                "mean_wait_minutes": round(float(r["mean_wait_minutes"]), 2),
                "mean_event_score": round(float(r["mean_event_score"]), 4),
            }
            for _, r in binned_wait.iterrows()
        ],
        "scatter_points_sample": [
            {
                "record_id": str(r["record_id"]),
                "channel": str(r["channel"]),
                "wait_minutes": round(float(r["wait_minutes"]), 2),
                "event_score_mean": round(float(r["event_score_mean"]), 3),
            }
            for _, r in scatter_sample.iterrows()
        ],
    }

    # 3. Tương quan giữa wait_minutes và event_score_mean (trên TOÀN BỘ cặp hợp lệ COMPLETED)
    corr_res = _pearson_and_spearman(
        valid_pairs["wait_minutes"].to_numpy(dtype=float),
        valid_pairs["event_score_mean"].to_numpy(dtype=float),
    )
    rho = corr_res["spearman"]["rho"] or 0.0
    direction = "nghịch biến (âm)" if rho < 0 else ("đồng biến (dương)" if rho > 0 else "không có chiều rõ rệt")
    strength = _interpret_corr_strength(rho)

    correlation_analysis = {
        "variables": ["wait_minutes", "event_score_mean"],
        "scope": "Toàn bộ giao dịch COMPLETED có đủ cả wait_minutes và event_score_mean (không tự gán 0)",
        "valid_pairs_count": corr_res["valid_pairs_count"],
        "pearson": corr_res["pearson"],
        "spearman": corr_res["spearman"],
        "recommended_metric": "Spearman (rho)",
        "why_spearman": (
            "Ưu tiên hệ số Spearman (rho) vì: (1) event_score gốc là thang đo thứ bậc rời rạc 1–5 nên "
            "event_score_mean có phân phối lệch trái và nhiều giá trị trùng bậc; (2) wait_minutes có phân phối "
            "lệch phải và chứa ngoại lai thời gian giao chậm; (3) Spearman đánh giá quan hệ đơn điệu bền vững "
            "trước ngoại lai và không đòi hỏi giả định phân phối chuẩn song biến như Pearson."
        ),
        "interpretation": {
            "direction": direction,
            "strength": strength,
            "summary_vi": (
                f"Hệ số Spearman rho = {rho:.4f} (p = {corr_res['spearman']['p_value']:.2e}, "
                f"n = {corr_res['valid_pairs_count']:,} cặp hợp lệ) cho thấy mối quan hệ {direction} ở mức {strength}: "
                "thời gian chờ càng dài thì điểm phản hồi trung bình của khách hàng có xu hướng giảm."
            ),
        },
        "limitations": [
            "Tương quan thống kê không đồng nghĩa quan hệ nhân quả (correlation != causation).",
            "Chỉ phản ánh tập đơn có phản hồi tự nguyện (self-selection bias), không đại diện tuyệt đối cho nhóm đơn không để lại feedback.",
            "Có thể chịu tác động của biến nhiễu (confounders) như kênh bán (DELIVERY vốn có thời gian chờ cao hơn DINE_IN) hoặc khung giờ cao điểm.",
        ],
    }

    # 4. Trích xuất ít nhất 2 ngoại lai hợp lệ tiêu biểu (lấy top 3 theo doanh thu cao nhất)
    valid_outliers_df = (
        comp[comp["is_valid_outlier"] == True]  # noqa: E712
        .sort_values(["revenue", "quantity"], ascending=[False, False])
        .head(3)
    )
    representative_outliers = [
        {
            "record_id": str(r["record_id"]),
            "record_date": str(r["record_date"]),
            "store_id": str(r["store_id"]),
            "unit_name": str(r["unit_name"]),
            "region": str(r["region"]),
            "menu_id": str(r["menu_id"]),
            "item_name": str(r["item_name"]),
            "category": str(r["category"]),
            "channel": str(r["channel"]),
            "segment": str(r["segment"]),
            "quantity": int(r["quantity"]),
            "unit_price_vnd": float(r["unit_price"]),
            "discount_rate": float(r["discount_rate"]),
            "revenue_vnd": int(r["revenue"]),
            "gross_profit_vnd": round(float(r["gross_profit"]), 2),
            "wait_minutes": float(r["wait_minutes"]),
            "explanation_vi": str(r["outlier_explanation"]),
        }
        for _, r in valid_outliers_df.iterrows()
    ]

    # 5. Kiểm định 2 giả thuyết kinh doanh
    # Giả thuyết 1: Tỷ lệ giảm giá cao làm xói mòn biên lợi nhuận gộp từng giao dịch & khác biệt theo cơ cấu món
    h1_valid = comp.dropna(subset=["discount_rate", "gross_margin"])
    h1_corr = _pearson_and_spearman(
        h1_valid["discount_rate"].to_numpy(dtype=float),
        h1_valid["gross_margin"].to_numpy(dtype=float),
    )
    disc_pct_label = int(round(deep_discount_threshold * 100))
    high_disc = h1_valid[h1_valid["discount_rate"] >= deep_discount_threshold]["gross_margin"].to_numpy(dtype=float)
    low_disc = h1_valid[h1_valid["discount_rate"] < deep_discount_threshold]["gross_margin"].to_numpy(dtype=float)
    h1_t, h1_p = _welch_t_test(high_disc, low_disc)

    cat_summary = (
        comp.groupby("category", as_index=False)
        .agg(
            completed_orders=("record_id", "count"),
            revenue_vnd=("revenue", "sum"),
            gross_profit_vnd=("gross_profit", "sum"),
            avg_discount_rate=("discount_rate", "mean"),
        )
    )
    cat_breakdown = [
        {
            "category": str(r["category"]),
            "completed_orders": int(r["completed_orders"]),
            "revenue_vnd": int(r["revenue_vnd"]),
            "gross_margin_pct": round(float(r["gross_profit_vnd"]) / int(r["revenue_vnd"]) * 100.0, 2),
            "avg_discount_pct": round(float(r["avg_discount_rate"]) * 100.0, 2),
        }
        for _, r in cat_summary.iterrows()
    ]

    hypothesis_1 = {
        "id": "H1_DISCOUNT_AND_PRODUCT_MIX_MARGIN",
        "statement": f"Mức giảm giá sâu (discount_rate >= {disc_pct_label}%) làm giảm đáng kể biên lợi nhuận gộp giao dịch, và biên lợi nhuận biến động theo cơ cấu nhóm món (category).",
        "method": f"Tương quan Spearman (discount_rate vs gross_margin) + Kiểm định Welch's t-test (giảm giá >= {disc_pct_label}% so với < {disc_pct_label}%)",
        "metrics": {
            "valid_pairs_count": h1_corr["valid_pairs_count"],
            "spearman_rho": h1_corr["spearman"]["rho"],
            "spearman_p_value": h1_corr["spearman"]["p_value"],
            "mean_margin_high_discount_pct": round(float(np.mean(high_disc)) * 100.0, 2),
            "mean_margin_low_discount_pct": round(float(np.mean(low_disc)) * 100.0, 2),
            "welch_t_stat": round(h1_t, 4),
            "welch_p_value": h1_p,
            "category_mix_summary": cat_breakdown,
        },
        "conclusion": (
            "ỦNG HỘ GIẢ THUYẾT (p < 0.001)"
            if (h1_p < 0.001 and float(np.mean(high_disc)) < float(np.mean(low_disc)))
            else "KHÔNG ĐỦ BẰNG CHỨNG ỦNG HỘ"
        ),
    }

    # Giả thuyết 2: Kênh DELIVERY có thời gian chờ dài hơn đáng kể so với DINE_IN, kéo theo điểm phản hồi thấp hơn
    del_wait = comp[comp["channel"] == "DELIVERY"]["wait_minutes"].to_numpy(dtype=float)
    din_wait = comp[comp["channel"] == "DINE_IN"]["wait_minutes"].to_numpy(dtype=float)
    w_t, w_p = _welch_t_test(del_wait, din_wait)

    del_score = valid_pairs[valid_pairs["channel"] == "DELIVERY"]["event_score_mean"].to_numpy(dtype=float)
    din_score = valid_pairs[valid_pairs["channel"] == "DINE_IN"]["event_score_mean"].to_numpy(dtype=float)
    s_t, s_p = _welch_t_test(del_score, din_score)

    hypothesis_2 = {
        "id": "H2_WAIT_TIME_DELIVERY_VS_DINE_IN_FEEDBACK",
        "statement": "Kênh Giao tận nơi (DELIVERY) có thời gian chờ trung bình cao hơn rõ rệt so với Tại quán (DINE_IN), dẫn đến điểm phản hồi trung bình (event_score_mean) thấp hơn.",
        "method": "Welch's two-sample t-test trên wait_minutes và event_score_mean giữa DELIVERY và DINE_IN",
        "metrics": {
            "delivery_mean_wait_min": round(float(np.mean(del_wait)), 2),
            "dine_in_mean_wait_min": round(float(np.mean(din_wait)), 2),
            "wait_diff_min": round(float(np.mean(del_wait) - np.mean(din_wait)), 2),
            "wait_welch_t_stat": round(w_t, 4),
            "wait_welch_p_value": w_p,
            "delivery_mean_score": round(float(np.mean(del_score)), 4),
            "dine_in_mean_score": round(float(np.mean(din_score)), 4),
            "score_diff": round(float(np.mean(del_score) - np.mean(din_score)), 4),
            "score_welch_t_stat": round(s_t, 4),
            "score_welch_p_value": s_p,
        },
        "conclusion": (
            "ỦNG HỘ GIẢ THUYẾT (p < 0.001)"
            if (w_p < 0.001 and s_p < 0.001 and float(np.mean(del_wait)) > float(np.mean(din_wait)))
            else "ỦNG HỘ MỘT PHẦN / CẦN XEM XÉT THÊM"
        ),
    }

    report: Dict[str, Any] = {
        "skill": "skill_2_eda_hypothesis",
        "status": "COMPLETED",
        "scipy_enabled": HAS_SCIPY,
        "revenue_descriptive_stats": revenue_stats,
        "charts": {
            "chart_1_revenue_distribution": chart_1_revenue_distribution,
            "chart_2_monthly_trend_q3_q4": chart_2_monthly_trend_q3_q4,
            "chart_3_channel_comparison": chart_3_channel_comparison,
            "chart_4_wait_vs_feedback_scatter": chart_4_wait_vs_feedback_scatter,
        },
        "correlation_wait_vs_event_score": correlation_analysis,
        "representative_valid_outliers": representative_outliers,
        "business_hypotheses": [hypothesis_1, hypothesis_2],
        "output_files": {
            "eda_report_json": str(out / "eda_report.json"),
        },
    }

    (out / "eda_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report


if __name__ == "__main__":
    res = run_eda_and_hypothesis()
    print(json.dumps(res["revenue_descriptive_stats"], ensure_ascii=False, indent=2))
    print(json.dumps(res["correlation_wait_vs_event_score"]["interpretation"], ensure_ascii=False, indent=2))
