import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trợ lý Phân tích Dữ liệu Mộc Sáng — Đề 02",
  description:
    "Hệ thống phân tích dữ liệu chuẩn hóa và tư vấn điều hành cho Chuỗi cà phê Mộc Sáng với 4 kỹ năng xử lý độc lập và 3 chốt kiểm tra xác nhận của người dùng.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
