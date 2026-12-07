# TASK 1: Kiến trúc Hệ thống & Thiết kế 4 Skills — Mộc Sáng Data Analytics Agent (Đề 02)

Tài liệu này mô tả kiến trúc tổng thể của ứng dụng web **Mộc Sáng Data Analytics Agent** (Next.js 14 App Router + TypeScript + Tailwind CSS + Python FastAPI/Vercel Serverless Functions) phục vụ bài toán phân tích dữ liệu Chuỗi cà phê Mộc Sáng (`public/Du_lieu/De_02/`).

---

## 1. Tổng quan Kiến trúc Hệ thống

Hệ thống được thiết kế theo mô hình **Hybrid Web-Agent Architecture**, tách biệt rõ giữa:
- **Frontend Layer (Next.js 14 App Router, TypeScript, Tailwind CSS):** Giao diện tương tác trực quan cho phép tải/chọn tập dữ liệu, theo dõi tiến trình từng Skill, hiển thị cảnh báo tại **3 chốt kiểm tra Human-in-the-Loop (HITL)**, xem bảng biểu/biểu đồ EDA & KPI, và tải xuống các tệp đầu ra (`clean_orders.csv`, `quarantine.csv`, `duplicates.csv`, báo cáo JSON/Markdown).
- **Backend Compute Layer (Python FastAPI / Vercel Python Serverless Functions tại `api/index.py`):** Thực thi toàn bộ tính toán xác định (deterministic computation) bằng `pandas`, `numpy`, `scipy`, và `decimal.Decimal` (`ROUND_HALF_UP`). **Tuyệt đối không dùng LLM để cộng tổng, làm tròn hay tính KPI.**
- **Modular Agent Skills Layer (`agent_skills/`):** 4 mô-đun Python độc lập, có giao diện vào/ra (Input/Output contract) rõ ràng, tái sử dụng được cho cả dữ liệu lịch sử 2025 và lô chạy lại `replay_batch.csv` (01/2026).

### Sơ đồ Luồng Dữ liệu & 3 Chốt Kiểm tra (End-to-End Pipeline)

```mermaid
flowchart TD
    A["Tiếp nhận Dữ liệu<br/>public/Du_lieu/De_02/ hoặc Upload CSV<br/>(source_A, source_B, units, items, parties, targets, context, events, replay_batch)"]
    A --> M["Kiểm tra Manifest & Schema<br/>(SHA-256, UTF-8 BOM, schema_mapping.json)"]

    M --> S1["Skill 1: skill_1_data_prep.py<br/>Chuẩn hóa, khử trùng, cách ly, đối soát"]
    S1 --> G1{"GATE 1 (HITL)<br/>Schema & Control Total Check"}

    G1 -- "Auto-Pass (100% khớp, 0 xung đột trùng mã)" --> S2
    G1 -- "Mandatory Pause (Thiếu cột, lệch tổng, trùng mã khác nội dung)" --> H1["Con người xem xét<br/>quarantine.csv / duplicates.csv<br/>Phê duyệt hoặc Dừng"]
    H1 -- "Phê duyệt tiếp tục" --> S2
    H1 -- "Hủy / Giữ bản cũ" --> STOP1["Dừng Pipeline<br/>Bảo toàn kết quả hợp lệ trước đó"]

    S2["Skill 2: skill_2_eda_hypothesis.py<br/>Nối danh mục N:1, gộp events trước nối,<br/>EDA, tương quan, ngoại lai & giả thuyết"]
    S2 --> G2{"GATE 2 (HITL)<br/>Anti-Fanout Join & Event Aggregation Check"}

    G2 -- "Auto-Pass (0 fanout, khóa danh mục duy nhất, events gộp chuẩn)" --> S3
    G2 -- "Mandatory Pause (Phát hiện fanout, trùng khóa danh mục, doanh thu lệch sau nối)" --> H2["Con người kiểm tra<br/>Join Integrity Report"]
    H2 -- "Phê duyệt / Khắc phục" --> S3
    H2 -- "Hủy" --> STOP2["Dừng Pipeline"]

    S3["Skill 3: skill_3_kpi_diagnostic.py<br/>Tính 5 KPI chung + KPI riêng Mục 5,<br/>Phân rã Q3 vs Q4 2025 theo nhiều chiều"]
    S3 --> S4["Skill 4: skill_4_qa_testing.py<br/>8 kịch bản QA tự động & Idempotency<br/>với replay_batch.csv (chạy 2 lần)"]
    S4 --> G3{"GATE 3 (HITL)<br/>KPI Reconciliation & Statistical Sanity Check"}

    G3 -- "Auto-Pass (8/8 QA Pass, tổng phân rã khớp 100%, idempotency Pass)" --> OUT
    G3 -- "Mandatory Pause (QA Fail, lệch tổng phân rã Q4-Q3, bất thường thống kê)" --> H3["Con người thẩm định<br/>QA & Reconciliation Report"]
    H3 -- "Phê duyệt xuất báo cáo" --> OUT
    H3 -- "Từ chối" --> STOP3["Chặn xuất báo cáo mới"]

    OUT["Xuất Báo cáo & Tải tệp<br/>Dashboard Next.js + Download:<br/>clean_orders.csv, quarantine.csv, duplicates.csv,<br/>kpi_summary.json, qa_report.json"]
```

---

## 2. Thiết kế 3 Chốt Kiểm tra Human-in-the-Loop (HITL Gates)

Mỗi chốt kiểm tra trả về đối tượng trạng thái `GateResult` gồm: `gate_id`, `status` (`AUTO_PASS` | `REQUIRES_APPROVAL` | `HARD_STOP`), `metrics`, `violations`, và `recommended_action`.

### Gate 1: Schema & Control Total Check (Sau `skill_1_data_prep.py`)
Mục tiêu: Đảm bảo toàn vẹn dữ liệu đầu vào trước khi chuyển sang EDA và phân tích.

| Tiêu chí kiểm tra | Điều kiện Agent tự động chạy tiếp (`AUTO_PASS`) | Điều kiện bắt buộc dừng / chờ phê duyệt (`REQUIRES_APPROVAL` / `HARD_STOP`) |
|---|---|---|
| **Cột bắt buộc (Mục 2)** | Đủ 100% 12 cột bắt buộc sau ánh xạ `schema_mapping.json` cho cả `source_A` và `source_B`. | **HARD_STOP:** Thiếu bất kỳ cột bắt buộc nào → dừng xuất kết quả mới, giữ nguyên kết quả hợp lệ trước đó. |
| **Phương trình đối soát (Control Total)** | `raw_rows == clean_rows + quarantine_rows + duplicate_rows` (sai số = 0; mỗi dòng chỉ thuộc đúng 1 tập). | **HARD_STOP:** Bất kỳ sai lệch nào giữa tổng dòng thô và tổng 3 tập đầu ra. |
| **Xung đột trùng mã (`record_id`)** | Mọi bản ghi trùng `record_id` đều có nội dung nghiệp vụ tương đương nhau (giữ 1 bản, đẩy bản dư vào `duplicates.csv`). | **REQUIRES_APPROVAL:** Phát hiện trùng `record_id` nhưng nội dung nghiệp vụ khác nhau → cách ly toàn bộ nhóm mã, buộc con người kiểm tra (không tự chọn). |
| **Tỷ lệ cách ly (`quarantine_rate`)** | `quarantine_rows / raw_rows <= 15%` (ngưỡng kiểm soát bất thường dữ liệu) và `clean_rows > 0`. | **REQUIRES_APPROVAL:** Tỷ lệ cách ly vượt ngưỡng cảnh báo (> 15%) hoặc xuất hiện mã lỗi mới bất thường. |
| **Bảo toàn trạng thái hợp lệ** | Bảng sạch giữ đủ 3 trạng thái hợp lệ `COMPLETED`, `CANCELLED`, `RETURNED` (không xóa nhầm đơn hủy/trả). | **REQUIRES_APPROVAL:** Một trạng thái hợp lệ bị loại bỏ hoàn toàn ngoài ý muốn. |

### Gate 2: Anti-Fanout Join & Event Aggregation Check (Trước `skill_3_kpi_diagnostic.py`)
Mục tiêu: Ngăn chặn lỗi nhân bản dòng (fanout) khi nối bảng danh mục, `events.csv`, `targets.csv`, và `context.csv`.

| Tiêu chí kiểm tra | Điều kiện Agent tự động chạy tiếp (`AUTO_PASS`) | Điều kiện bắt buộc dừng / chờ phê duyệt (`REQUIRES_APPROVAL` / `HARD_STOP`) |
|---|---|---|
| **Tính duy nhất khóa danh mục** | `units.store_id` (30 dòng), `items.menu_id` (120 dòng), `parties.customer_id` (6.000 dòng), `targets.(month, store_id)` (360 dòng), `context.(month, store_id)` (360 dòng) đều duy nhất 100%. | **HARD_STOP:** Bất kỳ bảng danh mục hoặc bảng bổ sung nào bị trùng khóa chính. |
| **Anti-Fanout sau nối danh mục & events** | `len(clean_orders_enriched) == len(clean_orders)` và `SUM(revenue)` trước nối = `SUM(revenue)` sau nối (chính xác từng VNĐ). | **HARD_STOP:** Số dòng tăng lên sau khi nối hoặc tổng doanh thu thay đổi. |
| **Quy tắc tổng hợp `events.csv`** | `events.csv` được gộp theo `record_id` trước khi nối (`event_count`, `event_score_mean`). Giao dịch không có sự kiện có `event_count = 0` và `event_score_mean = NaN/None` (tuyệt đối không gán 0). | **HARD_STOP:** Có giao dịch không sự kiện bị gán `event_score_mean = 0` hoặc sự kiện của đơn bị cách ly (`quarantine`) kéo ngược đơn đó vào bảng sạch. |
| **Cấp độ nối `targets` & `context`** | KPI được gộp về đúng cấp `(month, store_id)` trước khi nối `targets` và `context`; `SUM(revenue_target)` không bị nhân theo số giao dịch. | **HARD_STOP:** Phát hiện nối trực tiếp `targets`/`context` vào bảng chi tiết giao dịch làm phồng chỉ tiêu. |

### Gate 3: KPI Reconciliation & Statistical Sanity Check (Trước khi xuất báo cáo)
Mục tiêu: Xác nhận tính chính xác tuyệt đối của công thức tài chính, phân rã chênh lệch Q3 vs Q4, và kết quả kiểm thử tự động.

| Tiêu chí kiểm tra | Điều kiện Agent tự động chạy tiếp (`AUTO_PASS`) | Điều kiện bắt buộc dừng / chờ phê duyệt (`REQUIRES_APPROVAL` / `HARD_STOP`) |
|---|---|---|
| **Đối soát làm tròn `ROUND_HALF_UP`** | Doanh thu `r` tính bằng `Decimal` với `ROUND_HALF_UP` đến VNĐ; đơn `CANCELLED`/`RETURNED` có `r = 0, c = 0, g = 0`. | **HARD_STOP:** Phát hiện `r != 0` hoặc `c != 0` ở đơn `CANCELLED`/`RETURNED`, hoặc phát hiện sai số làm tròn Banker's Rounding. |
| **Khớp tổng phân rã Q3 vs Q4 2025** | Với mỗi chiều phân tích độc lập (`region`, `channel`, `category`, `segment`, `store_id`), tổng chênh lệch `(Q4 - Q3)` của các nhóm không giao nhau khớp 100% với chênh lệch tổng toàn chuỗi (sai số = 0 VNĐ). | **REQUIRES_APPROVAL:** Lệch tổng phân rã hoặc thiếu phạm vi đơn vị giữa Q3 và Q4. |
| **Kiểm tra mẫu số bằng 0 & Biên lợi nhuận** | Không có lỗi `ZeroDivisionError`/`Inf`; mẫu số 0 trả về `NA` kèm giải thích; biên lợi nhuận tổng = `SUM(g)/SUM(r)` (không lấy trung bình biên từng đơn). | **HARD_STOP:** Xuất hiện `Inf`, `NaN` không có giải thích, hoặc công thức tỷ lệ bị tính bằng trung bình cộng. |
| **Kết quả Skill 4 (8 kịch bản QA & Idempotency)** | 8/8 kịch bản QA đạt (`PASS`), bao gồm nạp `replay_batch.csv` 2 lần cho cùng tập khóa hợp lệ & tổng doanh thu; tháng 01/2026 không tự điền `revenue_target = 0`. | **REQUIRES_APPROVAL:** Có bất kỳ test case nào `FAIL` → hiển thị chi tiết lỗi để kỹ sư/nhà phân tích duyệt hoặc sửa trước khi xuất báo cáo. |

---

## 3. Thiết kế Chi tiết 4 Skills Độc lập (`agent_skills/`)

Toàn bộ 4 Skills đặt tại `agent_skills/`, tuân thủ thiết kế stateless (nhận đầu vào qua tham số/đường dẫn, trả về cấu trúc dữ liệu chuẩn hóa + xuất file), có thể chạy độc lập qua CLI hoặc gọi từ FastAPI (`api/index.py`).

### Skill 1: `agent_skills/skill_1_data_prep.py` — Chuẩn bị, Làm sạch, Đối soát & Hợp nhất
- **Input:** `data_dir` (chứa `source_A.csv`, `source_B.csv`, `schema_mapping.json`, `units.csv`, `items.csv`, `parties.csv`, `manifest.json`) hoặc danh sách file tải lên.
- **Logic xử lý:**
  1. Đọc CSV với `encoding="utf-8-sig"` bằng thư viện `csv`/`pandas` (dtype `str` ban đầu để không mất dữ liệu gốc), gắn `source_file` và `source_row` (bắt đầu từ 1 sau dòng tiêu đề).
  2. Ánh xạ tên cột theo `schema_mapping.json` (`src_*` của `source_B.csv` → chuẩn). Kiểm tra đủ 12 cột bắt buộc (Mục 2); nếu thiếu → trả về `HARD_STOP`.
  3. Chuẩn hóa chuỗi: `strip()` tất cả trường mã; chuyển chữ hoa (`upper()`) cho `record_id`, `store_id`, `menu_id`, `customer_id`, `channel`, `status`.
  4. Khử trùng theo `record_id` sau chuẩn hóa:
     - So sánh nội dung nghiệp vụ của các dòng cùng `record_id`.
     - Nếu tương đương: giữ 1 bản đầu tiên, ghi các bản dư vào `duplicates.csv`.
     - Nếu khác nội dung nghiệp vụ: cách ly toàn bộ nhóm mã đó, gắn cờ `CONFLICTING_DUPLICATE` để Gate 1 dừng chờ con người duyệt.
  5. Kiểm tra hợp lệ từng dòng sau khử trùng (gom tất cả lý do lỗi vào chuỗi `reason`, không đếm trùng dòng):
     - Thiếu khóa (`record_id`, `store_id`, `menu_id`, `customer_id`) hoặc sai khóa ngoại (`units.csv`, `items.csv`, `parties.csv`).
     - `record_date`: chỉ chấp nhận đúng 2 định dạng `YYYY-MM-DD` hoặc `DD/MM/YYYY` và phải là ngày hợp lệ trên lịch (loại các ngày như `2025-02-30`).
     - Chuyển đổi số (bỏ dấu phẩy ngăn hàng nghìn `,` trước khi ép kiểu): `quantity` phải là số nguyên `> 0` (không đặt ngưỡng trên để tự xóa ngoại lai lớn; không diễn giải `<= 0` thành `RETURNED`); `unit_price >= 0`; `unit_cost >= 0`; `discount_rate` trong `[0, 1]`; `wait_minutes >= 0`.
     - `channel` thuộc `{DINE_IN, TAKEAWAY, DELIVERY}`; `status` thuộc `{COMPLETED, CANCELLED, RETURNED}`.
  6. Xuất `clean_orders.csv`, `quarantine.csv` (kèm `reason`, `source_file`, `source_row`), `duplicates.csv`, và `reconciliation_summary` chứng minh `raw_rows == clean_rows + quarantine_rows + duplicate_rows`.
- **Output:** `PrepResult` + kết quả đánh giá **Gate 1**.

### Skill 2: `agent_skills/skill_2_eda_hypothesis.py` — EDA, Thống kê Mô tả, Tương quan, Ngoại lai & Giả thuyết
- **Input:** `clean_orders` (từ Skill 1), `units.csv`, `items.csv`, `parties.csv`, `events.csv`, `context.csv`.
- **Logic xử lý:**
  1. Kiểm tra duy nhất khóa của `units`, `items`, `parties`. Nối nhiều–một (`many_to_one`) vào `clean_orders`.
  2. Tổng hợp `events.csv` theo `record_id` trước khi nối:
     - `event_count`: tổng số sự kiện (giao dịch không có sự kiện → `0`).
     - `feedback_event_count`: số sự kiện có `event_type == 'FEEDBACK'`.
     - `event_score_mean`: trung bình `event_score` của riêng `record_id` (không có sự kiện → `NaN`/`None`, tuyệt đối không gán `0`).
     - Chỉ left-join vào `clean_orders` để sự kiện của đơn `quarantine` không kéo đơn đó quay lại bảng phân tích.
  3. Kiểm tra **Gate 2 (Anti-Fanout)**: xác nhận số dòng và tổng doanh thu không đổi sau nối.
  4. Tính các trường giao dịch bổ sung (`revenue`, `gross_cost`, `gross_profit`, `gross_margin = g/r` khi `r > 0` ngược lại `NA`).
  5. Thống kê mô tả (công bố rõ quy ước `ddof=1` — sample std, áp dụng nhất quán toàn bài): `count`, `mean`, `std`, `min`, `Q1`, `median`, `Q3`, `max`, `skew` cho `quantity`, `unit_price`, `unit_cost`, `discount_rate`, `wait_minutes`, `revenue`, `gross_profit`, `gross_margin`, `event_score_mean`.
  6. Đánh dấu ngoại lai (IQR `1.5*IQR` và Z-score `|z| > 3`) nhưng **KHÔNG tự xóa** các giao dịch hợp lệ.
  7. Ma trận tương quan (Pearson & Spearman qua `scipy.stats`) trên toàn bộ giao dịch `COMPLETED` có đủ cả hai giá trị, **công bố rõ số cặp hợp lệ `n_valid_pairs` và `p-value`** cho từng cặp (ví dụ: `wait_minutes` vs `event_score_mean`, `discount_rate` vs `gross_margin`, `quantity` vs `revenue`).
  8. Tạo danh sách giả thuyết kinh doanh có kiểm định thống kê (ví dụ: thời gian chờ cao làm giảm điểm phản hồi; mức chiết khấu cao theo kênh/nhóm hàng ảnh hưởng biên lợi nhuận gộp).
- **Output:** `EdaResult` + kết quả đánh giá **Gate 2**.

### Skill 3: `agent_skills/skill_3_kpi_diagnostic.py` — Tính 5 KPI Chung, KPI Riêng Mục 5 & Phân rã Q3 vs Q4 2025
- **Input:** `clean_orders_enriched` (từ Skill 2), `targets.csv`, `context.csv`.
- **Logic xử lý:**
  1. Tính doanh thu, giá vốn, lợi nhuận gộp bằng `decimal.Decimal` với `ROUND_HALF_UP`:
     - Nếu `status == 'COMPLETED'`:
       - `r = (Decimal(quantity) * Decimal(unit_price) * (Decimal('1') - Decimal(discount_rate))).quantize(Decimal('1'), rounding=ROUND_HALF_UP)`
       - `c = Decimal(quantity) * Decimal(unit_cost)`
       - `g = r - c`
     - Nếu `status in ('CANCELLED', 'RETURNED')`: `r = 0`, `c = 0`, `g = 0` (không trừ lần thứ hai).
  2. Tính **5 KPI chung bắt buộc**:
     - Tổng doanh thu: `SUM(r)`
     - Tổng lợi nhuận gộp: `SUM(g)`
     - Biên lợi nhuận gộp: `SUM(g) / SUM(r)` (`NA` nếu `SUM(r) == 0`)
     - Giá trị giao dịch hoàn tất bình quân (AOV): `SUM(r) / COUNT(COMPLETED)` (`NA` nếu `COUNT(COMPLETED) == 0`)
     - Tỷ lệ hoàn thành chỉ tiêu: gộp KPI về đúng cấp `(month, store_id)` trước khi nối `targets.csv`, sau đó tính `SUM(r) / SUM(revenue_target)` tại cùng cấp tháng–đơn vị (`NA` nếu `SUM(revenue_target) == 0` hoặc chưa có chỉ tiêu như tháng 01/2026).
  3. Tính **KPI riêng (Mục 5 Từ điển)**:
     - **Tỷ lệ đơn có phản hồi (Feedback Response Rate)** = `Số đơn COMPLETED có ít nhất một sự kiện FEEDBACK / Tổng số đơn COMPLETED` (`NA` nếu mẫu số = 0).
  4. **So sánh & Phân rã Q3 (07–09/2025) vs Q4 (10–12/2025)** trên cùng phạm vi đơn vị:
     - `delta = Q4 - Q3`, `pct_change = (Q4 - Q3) / Q3` (nếu `Q3 != 0`, ngược lại `NA`).
     - Phân rã đóng góp riêng lẻ theo từng chiều không giao nhau: `region`, `channel`, `category`, `segment`, `store_id` (đảm bảo tổng chênh lệch các nhóm trong mỗi chiều khớp 100% chênh lệch tổng; không cộng đóng góp của 2 chiều khác nhau).
     - Kết hợp bối cảnh `context.csv` (`promo_index`, `operating_days`) ở cấp `(month, store_id)` để chẩn đoán nguyên nhân biến động Q3 → Q4.
- **Output:** `KpiDiagnosticResult`.

### Skill 4: `agent_skills/skill_4_qa_testing.py` — 8 Kịch bản Kiểm thử Tự động & Idempotency (`replay_batch.csv`)
- **Input:** `data_dir`, kết quả từ Skill 1–3, và `replay_batch.csv`.
- **8 Kịch bản Kiểm thử Tự động (QA Suite):**
  1. **TC01 — Manifest & Integrity Check:** Kiểm tra sự tồn tại, số dòng vật lý và mã SHA-256 của 9 tệp so với `manifest.json`.
  2. **TC02 — Control Total Reconciliation:** Xác nhận `raw_rows == clean_rows + quarantine_rows + duplicate_rows` và không trùng lặp dòng giữa 3 tập.
  3. **TC03 — Schema Missing Column Fail-Safe:** Giả lập thiếu 1 cột bắt buộc (ví dụ xóa `unit_price` trên bản sao bộ nhớ) → kiểm tra Skill 1 dừng đúng quy tắc (`HARD_STOP`) và bảo toàn kết quả cũ.
  4. **TC04 — Rounding (`ROUND_HALF_UP`) & Zero-Revenue Status Check:** Kiểm tra các trường hợp biên `x.5 VNĐ` làm tròn lên (`10.5 → 11`) và mọi đơn `CANCELLED`/`RETURNED` có `r = 0, c = 0, g = 0`.
  5. **TC05 — Anti-Fanout & Orphan Event Isolation:** Kiểm tra số dòng và tổng doanh thu trước/sau nối danh mục & events bằng nhau; đơn không có sự kiện có `event_score_mean = NA` (không phải 0); sự kiện gắn đơn `quarantine` không kéo đơn đó vào bảng sạch.
  6. **TC06 — Target Aggregation & Ratio-of-Sums Check:** Kiểm tra `SUM(revenue_target)` khớp đúng 360 dòng `targets.csv` (không bị nhân bản theo giao dịch) và biên lợi nhuận tổng = `SUM(g)/SUM(r)`.
  7. **TC07 — Q3 vs Q4 Decomposition Reconciliation:** Kiểm tra tổng chênh lệch `(Q4 - Q3)` theo từng chiều (`region`, `channel`, `category`, `segment`) đều khớp 100% với chênh lệch tổng toàn chuỗi.
  8. **TC08 — Idempotency với `replay_batch.csv` (chạy 2 lần):** Nạp `replay_batch.csv` (1.000 giao dịch mới 01/2026 + 50 giao dịch đã có) hai lần liên tiếp trên bản sao trạng thái lịch sử 2025:
     - Lần 1 và Lần 2 phải tạo ra **cùng tập khóa `record_id` hợp lệ** và **cùng tổng doanh thu**.
     - Tháng 01/2026 chưa có `targets` và `events` → `revenue_target` và tỷ lệ hoàn thành chỉ tiêu trả về `NA` (không điền 0 hay kết luận không đạt).
     - Không làm biến đổi dữ liệu lịch sử 2025 gốc.
- **Output:** `QaReport` + kết quả đánh giá **Gate 3**.

---

## 4. Quy ước Kỹ thuật & Công thức Chuẩn (Trích từ `DATA_DICTIONARY.md`)

- **Bảng giao dịch chuẩn (12 cột bắt buộc):** `record_id`, `record_date`, `store_id`, `menu_id`, `customer_id`, `channel`, `quantity`, `unit_price`, `unit_cost`, `discount_rate`, `status`, `wait_minutes`.
- **Ánh xạ `source_B.csv`:** Mọi cột có tiền tố `src_` được đổi sang tên chuẩn qua `schema_mapping.json`.
- **Công thức doanh thu:** $r = \text{ROUND\_HALF\_UP}(\text{quantity} \times \text{unit\_price} \times (1 - \text{discount\_rate}))$ nếu `status == COMPLETED`, ngược lại $r = 0$.
- **Công thức giá vốn & lợi nhuận gộp:** $c = \text{quantity} \times \text{unit\_cost}$ nếu `COMPLETED` (ngược lại $0$); $g = r - c$.
- **KPI riêng Mục 5:**
  $$\text{Tỷ lệ đơn có phản hồi} = \frac{\text{Số đơn COMPLETED có ít nhất 1 sự kiện FEEDBACK}}{\text{Tổng số đơn COMPLETED}}$$
- **Phân tích lịch sử vs Kiểm thử:** Tuyệt đối không gộp `replay_batch.csv` vào KPI lịch sử năm 2025.
