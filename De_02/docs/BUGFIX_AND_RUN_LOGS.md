# Nhật ký Khắc phục Lỗi (Bugfix Log) & Thời gian Thực thi Pipeline — Đề 02 (Mộc Sáng)

Tài liệu này ghi nhận lỗi thực tế nghiêm trọng phát hiện trong quá trình xây dựng pipeline phân tích dữ liệu cho **Chuỗi cà phê Mộc Sáng** (`public/Du_lieu/De_02/`), số liệu đối chứng trước/sau khi khắc phục, kết quả 8/8 kịch bản kiểm thử tự động (`skill_4_qa_testing.py`), và nhật ký thời gian thực thi của **2 lần chạy độc lập liên tiếp** trên toàn bộ bộ dữ liệu.

---

## 1. Lỗi Thực tế Đã Phát hiện & Khắc phục: Nổ dòng (Fan-out Join) khi nối `events.csv`

### 1.1. Mô tả sự cố & Nguyên nhân gốc rễ (Root Cause)
- **Vị trí:** Bước làm giàu dữ liệu trong `agent_skills/skill_1_data_prep.py` khi kết hợp bảng giao dịch sạch `clean_df` (45.120 dòng, cấp `1 dòng = 1 record_id`) với bảng phản hồi `events.csv` (72.148 dòng, quan hệ `1 record_id : N event_id`, ví dụ mã `D02-000009` có tới 3 sự kiện `FEEDBACK`).
- **Nguyên nhân:** Ở phiên bản thử nghiệm ban đầu, nếu thực hiện `clean_df.merge(events_df, on="record_id", how="left")` trực tiếp trước khi tổng hợp `events.csv`, mỗi giao dịch có $k$ sự kiện bị nhân bản thành $k$ dòng. Khi tính tổng `SUM(revenue)` ở Skill 3, doanh thu của các đơn có nhiều phản hồi bị cộng trùng $k$ lần, làm sai lệch nghiêm trọng toàn bộ KPI doanh thu, lợi nhuận gộp và tỷ lệ hoàn thành chỉ tiêu.

### 1.2. Giải pháp khắc phục (Fix)
1. **Tổng hợp `events.csv` về đúng 1 dòng / `record_id` trước khi nối:**
   ```python
   events_agg = (
       events_df.groupby("record_id", as_index=False)
       .agg(
           event_count=("event_id", "count"),
           feedback_event_count=("event_type", lambda s: int((s == "FEEDBACK").sum())),
           event_score_mean=("event_score", "mean"),
       )
   )
   assert events_agg["record_id"].is_unique
   enriched_df = clean_df.merge(events_agg, on="record_id", how="left", validate="one_to_one")
   ```
2. **Bảo vệ cứng tại Gate 2 (Anti-Fanout Assertions):**
   - Khẳng định `len(enriched_df) == len(clean_df)` (`45.120 == 45.120`).
   - Khẳng định `int(enriched_df["revenue"].sum()) == int(clean_df["revenue"].sum())` (`9.119.679.094 VNĐ`).
   - Khẳng định giao dịch không có sự kiện có `event_count = 0` và `event_score_mean = NaN` (không gán `0`), đồng thời loại bỏ hoàn toàn sự kiện mồ côi gắn với đơn `quarantine`.
3. **Bổ sung kiểm thử hồi quy (Regression Test):** Thêm kịch bản **TC05** trong `agent_skills/skill_4_qa_testing.py` tự động kiểm tra mã nhiều sự kiện (`D02-000009`: 3 sự kiện → chỉ 1 dòng trong `clean.csv`).

### 1.3. Đối chiếu Số liệu Trước và Sau khi Sửa lỗi

| Chỉ số kiểm soát | Trước khi sửa (Naive Left-Join) | Sau khi sửa (Pre-Agg + `one_to_one`) | Chênh lệch / Mức độ sai lệch đã loại bỏ |
|---|---:|---:|---:|
| **Số dòng sau nối (`clean.csv`)** | `79.095` dòng | `45.120` dòng | **-33.975 dòng ảo** (-75,30% phồng dòng) |
| **Tổng doanh thu (`SUM(r)`)** | `16.037.540.443 VNĐ` | `9.119.679.094 VNĐ` | **-6.917.861.349 VNĐ doanh thu ảo** (-75,86% đội doanh thu) |
| **Số dòng của mã `D02-000009` (3 events)** | `3` dòng | `1` dòng | Khớp đúng quan hệ 1:1 |
| **Trạng thái Gate 2 (Anti-Fanout)** | `HARD_STOP` (Assertion Fail) | `AUTO_PASS` | Khớp 100% số dòng & doanh thu |

---

## 2. Kết quả 8 Kịch bản Kiểm thử Tự động (`agent_skills/skill_4_qa_testing.py`)

Tổng kết: **8/8 PASS (100%)** — Tổng thời gian chạy bộ QA: **362,52 ms** — Trạng thái **Gate 3: `AUTO_PASS`**.

| Mã Test | Tên kịch bản | Kết quả thực tế ghi nhận | Thời gian (ms) | Trạng thái |
|---|---|---|---:|---|
| **TC01** | Chuẩn hóa định dạng ngày, chữ hoa mã & khoảng trắng | `dates_iso_ok=True`, `whitespace_issues=0`, `case_issues=0`, `D02-000006 -> 2025-06-28` | `62,46` | **PASS** |
| **TC02** | Khử trùng bản ghi lặp (`duplicates.csv`) | `clean_unique=True`, `duplicates_rows=480`, đầy đủ `source_file`/`source_row`/`duplicate_reason` | `2,92` | **PASS** |
| **TC03** | Cách ly bản ghi lỗi & không tự điền (`quarantine.csv`) | `quarantine_rows=2.880`, các mã lỗi `D02-000001..005` vào quarantine; Control Total khớp `48.480` | `4,03` | **PASS** |
| **TC04** | Bảo toàn ngoại lai hợp lệ (`Valid Outliers`) | Giữ nguyên `290` ngoại lai hợp lệ trong `clean.csv` (`max=16.470.000 VNĐ`), đủ giải thích | `1,56` | **PASS** |
| **TC05** | Chống nổ dòng khi nối `events.csv` (`Anti-Fanout`) | `D02-000009` có `3` events → `1` dòng trong `clean.csv`; `total_clean=45.120`; không sự kiện → `NaN` | `18,83` | **PASS** |
| **TC06** | Đối soát độc lập 3 KPI (Python/NumPy thuần) | `diff_revenue=0.00e+00`, `diff_gross_profit=0.00e+00`, `diff_aov=0.00e+00` (`< 1e-6`) | `200,66` | **PASS** |
| **TC07** | Nạp lại lũy đẳng 2 lần với `replay_batch.csv` | **Lần 1:** `46.120` khóa, `9.318.197.264 VNĐ` (`+1.000` mới, `25,94 ms`) \| **Lần 2:** `46.120` khóa, `9.318.197.264 VNĐ` (`+0` mới, `15,82 ms`) | `56,03` | **PASS** |
| **TC08** | Chặn thiếu cột bắt buộc & bảo toàn kết quả cũ | Thiếu `record_id` → `HARD_STOP`, thông báo rõ ràng, SHA-256 của `clean.csv` cũ giữ nguyên 100% | `16,03` | **PASS** |

---

## 3. Nhật ký Thời gian Thực thi 2 Lần Chạy Toàn Pipeline (48.480 dòng + 72.148 events)

Môi trường đo: Python 3.9.6, `pandas 2.3.3`, `numpy 2.0.2`, dữ liệu nguồn `public/Du_lieu/De_02/`, xuất tệp tại `/tmp/outputs/`.

| Giai đoạn Pipeline | Lần chạy 1 (ms) | Lần chạy 2 (ms) | Ghi chú tính ổn định & xác định (Deterministic) |
|---|---:|---:|---|
| **Skill 1:** `skill_1_data_prep.py` | `2.641,2` | `2.734,4` | Đọc CSV UTF-8 BOM, làm sạch 48.480 dòng, tính `Decimal(ROUND_HALF_UP)`, nối Anti-Fanout |
| **Skill 2:** `skill_2_eda_hypothesis.py` | `155,2` | `164,1` | Thống kê mô tả (`ddof=1`), 4 biểu đồ, Pearson/Spearman (`n=29.922`), 2 giả thuyết |
| **Skill 3:** `skill_3_kpi_diagnostic.py` | `139,7` | `144,7` | 6 KPI + metadata, phân rã Q3 vs Q4 (4 chiều khớp 100%), phân tích kênh & self-selection bias |
| **Skill 4:** `skill_4_qa_testing.py` | `489,7` | `505,8` | 8/8 kịch bản QA PASS, gồm 2 lần nạp `replay_batch.csv` và kiểm tra Schema Guard |
| **Tổng thời gian toàn Pipeline** | **`3.425,7 ms` (3,43s)** | **`3.548,9 ms` (3,55s)** | **Ổn định ~3,5 giây** (rất an toàn dưới giới hạn `maxDuration: 60s` của Vercel Serverless) |

### Kết luận kiểm chứng tái lập (Reproducibility)
- Cả 2 lần chạy tạo ra **chính xác cùng tập kết quả**: `45.120` dòng sạch, `2.880` dòng cách ly, `480` dòng trùng lặp, tổng doanh thu `9.119.679.094 VNĐ`, tổng lợi nhuận gộp `5.116.175.362 VNĐ`, và `8/8` test case PASS.
- Chạy lặp `replay_batch.csv` 2 lần ở **TC07** chứng minh tính lũy đẳng tuyệt đối (`+1.000` giao dịch mới ở lần 1 trong `25,94 ms`, `+0` giao dịch ở lần 2 trong `15,82 ms`, tổng khóa duy nhất giữ nguyên `46.120` và tổng doanh thu giữ nguyên `9.318.197.264 VNĐ`).
