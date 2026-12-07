# Mộc Sáng Data Analytics Agent (Đề 02)

Ứng dụng Web phân tích dữ liệu bán hàng và vận hành cho **Chuỗi cà phê Mộc Sáng** (dữ liệu giả lập Đề 02), xây dựng trên kiến trúc **Next.js 14 (App Router, TypeScript, Tailwind CSS)** kết hợp **Python FastAPI / Vercel Python Serverless Functions** (`pandas`, `numpy`, `scipy`).

- Tài liệu kiến trúc chi tiết & 3 chốt kiểm tra HITL: [`docs/TASK1_ARCHITECTURE_AND_SKILLS.md`](docs/TASK1_ARCHITECTURE_AND_SKILLS.md)
- Từ điển dữ liệu chuẩn: [`public/Du_lieu/De_02/DATA_DICTIONARY.md`](public/Du_lieu/De_02/DATA_DICTIONARY.md)

---

## 1. Cấu trúc Thư mục Dự án

```text
.
├── api/
│   └── index.py                         # FastAPI app (Vercel Python Serverless Function)
├── agent_skills/
│   ├── __init__.py
│   ├── skill_1_data_prep.py             # Skill 1: Chuẩn hóa, khử trùng, cách ly & đối soát
│   ├── skill_2_eda_hypothesis.py        # Skill 2: Nối bảng anti-fanout, EDA, tương quan & giả thuyết
│   ├── skill_3_kpi_diagnostic.py        # Skill 3: 5 KPI chung + KPI riêng Mục 5, phân rã Q3 vs Q4 2025
│   └── skill_4_qa_testing.py            # Skill 4: 8 kịch bản QA tự động & Idempotency (replay_batch.csv)
├── docs/
│   └── TASK1_ARCHITECTURE_AND_SKILLS.md # Kiến trúc hệ thống, 3 HITL Gates & thiết kế 4 Skills
├── public/
│   └── Du_lieu/
│       └── De_02/                       # Bộ dữ liệu gốc Đề 02 (9 file CSV + manifest + schema_mapping + dictionary)
├── src/
│   └── app/
│       ├── globals.css
│       ├── layout.tsx
│       └── page.tsx                     # Giao diện chính Mộc Sáng Data Analytics Agent
├── next.config.mjs                      # Proxy /api/* -> FastAPI local khi dev
├── package.json                         # Next.js 14, TypeScript, Tailwind CSS
├── postcss.config.mjs
├── requirements.txt                     # pandas, numpy, scipy, fastapi, python-multipart, uvicorn
├── tailwind.config.ts
├── tsconfig.json
└── vercel.json                          # Cấu hình route /api/* & bundle dữ liệu trên Vercel
```

---

## 2. Bảng Phân công Công việc (Nhóm 5 Thành viên)

| STT | Họ và tên | Vai trò | Phạm vi phụ trách chính | Đầu ra (Deliverables) & Chốt kiểm tra |
|---:|---|---|---|---|
| 1 | **Đỗ Ngọc Ánh** | **Nhóm trưởng** | Điều phối chung, kiểm duyệt 3 chốt kiểm tra, tổng hợp Báo cáo Điều hành & thuyết trình. | Báo cáo Điều hành, Slide thuyết trình, nhật ký phê duyệt 3 chốt kiểm tra. |
| 2 | **Vũ Ngọc Linh** | **Thành viên** | Thiết kế kiến trúc hệ thống, xây dựng 4 Skills & triển khai ứng dụng lên Vercel. | `docs/TASK1_ARCHITECTURE_AND_SKILLS.md`, `api/index.py`, Web App Next.js, URL Vercel. |
| 3 | **Lê Thị Kiều Trang** | **Thành viên** | Xử lý chuẩn hóa dữ liệu, đối soát 48.480 dòng sạch/cách ly/trùng lặp & kiểm soát chất lượng. | `clean.csv`, `quarantine.csv`, `duplicates.csv`, **Chốt kiểm tra 1 & 2 ĐẠT**. |
| 4 | **Phạm Hà Ánh Ngọc** | **Thành viên** | Khám phá dữ liệu, trực quan hóa 4 biểu đồ & kiểm định giả thuyết kinh doanh. | `eda_report.json`, 4 biểu đồ tương tác tiếng Việt, ngoại lai hợp lệ & 2 giả thuyết. |
| 5 | **Nguyễn Phương Yến Nhi** | **Thành viên** | Tính toán hệ thống KPI, phân rã biến động Q3–Q4/2025 & thực hiện 8 kịch bản kiểm thử. | `kpi_diagnostic_report.json`, phân rã Q3–Q4 khớp 100%, `qa_report.json` (**8/8 ĐẠT**). |

---

## 3. Hướng dẫn Chạy Local (Development)

### Yêu cầu môi trường
- **Node.js** `>= 18.18` (khuyến nghị Node 20 LTS)
- **Python** `>= 3.9` (khuyến nghị Python 3.11/3.12)

### Bước 1: Cài đặt thư viện Python & chạy FastAPI Backend
```bash
python3 -m venv .venv
source .venv/bin/activate        # Trên Windows: .venv\Scripts\activate
pip install -r requirements.txt
npm run api:dev                  # Hoặc: uvicorn api.index:app --reload --port 8000
```
Kiểm tra API tại: `http://127.0.0.1:8000/api/health`

### Bước 2: Cài đặt thư viện Node & chạy Next.js 14 Frontend
Mở terminal thứ hai:
```bash
npm install
npm run dev
```
Truy cập ứng dụng tại: `http://localhost:3000` (Next.js tự động proxy mọi request `/api/*` sang `http://127.0.0.1:8000/api/*`).

---

## 4. Hướng dẫn Deploy Trực tuyến lên Vercel

Dự án đã được cấu hình sẵn [`vercel.json`](vercel.json) để chạy song song **Next.js 14** và **Python FastAPI Serverless Function (`api/index.py`)**.

### Cách 1: Deploy qua GitHub + Vercel Dashboard (Khuyến nghị)
1. Đẩy toàn bộ mã nguồn (bao gồm `public/Du_lieu/De_02/`, `api/index.py`, `agent_skills/`, `requirements.txt`, `vercel.json`) lên repository GitHub.
2. Đăng nhập [Vercel Dashboard](https://vercel.com/new) → chọn **Add New Project** → Import repository của nhóm.
3. Trong phần **Configure Project**:
   - **Framework Preset:** `Next.js` (tự động nhận diện).
   - **Build Command:** `next build` (mặc định).
   - **Root Directory:** `./` (thư mục gốc dự án).
4. Nhấn **Deploy**. Vercel sẽ tự động:
   - Cài đặt các gói trong `requirements.txt` cho Python runtime.
   - Đóng gói `public/Du_lieu/De_02/**` vào serverless function `api/index.py` (nhờ cấu hình `includeFiles` trong `vercel.json`).
   - Định tuyến mọi đường dẫn `/api/*` về `api/index.py`.
5. Sau khi deploy xong, kiểm tra:
   - Frontend: `https://<ten-du-an>.vercel.app`
   - Backend API Health: `https://<ten-du-an>.vercel.app/api/health`

### Cách 2: Deploy nhanh bằng Vercel CLI
```bash
npm i -g vercel
vercel login
vercel --prod
```

### Lưu ý quan trọng khi chạy trên Vercel Serverless
- Hệ thống tệp trên Vercel Serverless là **read-only**, ngoại trừ thư mục tạm `/tmp`. Khi xuất tệp tạm (`clean_orders.csv`, `quarantine.csv`, `duplicates.csv`) để người dùng tải xuống qua API, các Skill cần ghi vào `/tmp` hoặc trả trực tiếp luồng CSV (`StreamingResponse`) về trình duyệt.
- `maxDuration` được cấu hình `60` giây và `memory: 1024` MB trong `vercel.json` để xử lý trọn bộ ~48.480 dòng giao dịch + 72.148 dòng `events.csv` (lưu ý gói Hobby giới hạn timeout tối đa có thể thấp hơn nếu chưa bật Fluid Compute; luôn tối ưu vectorization bằng `pandas`/`numpy` thay vì vòng lặp Python thuần).
