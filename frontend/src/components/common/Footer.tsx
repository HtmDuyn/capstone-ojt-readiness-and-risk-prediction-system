import React, { useState } from 'react';
import { StudentDialog } from '@/components/student/StudentDialog';

const footerContent = {
  terms: {
    title: 'Điều khoản dịch vụ',
    paragraphs: [
      'Hệ thống hỗ trợ quản lý học vụ và thực tập OJT giữa sinh viên, nhà trường và doanh nghiệp. Sử dụng tài khoản được cấp cho công việc thuộc vai trò của bạn; không chia sẻ thông tin đăng nhập.',
      'Kiểm tra thông tin, bảng điểm và nội dung tệp trước khi xác nhận nhập hoặc gửi dữ liệu. Chỉ cập nhật dữ liệu mà bạn được phân quyền quản lý.',
      'Kết quả tra cứu, đề xuất lớp hỗ trợ và kết quả xét điều kiện OJT cần được sử dụng theo quy trình của nhà trường. Các quy định chính thức do nhà trường công bố vẫn là căn cứ áp dụng.',
    ],
  },
  privacy: {
    title: 'Chính sách bảo mật',
    paragraphs: [
      'Hệ thống xử lý thông tin tài khoản, hồ sơ sinh viên, kết quả học tập và dữ liệu thực tập để phục vụ quản lý OJT. Dữ liệu được hiển thị và thao tác theo quyền của từng vai trò.',
      'Không chia sẻ hồ sơ, bảng điểm hoặc tệp xuất cho người không có trách nhiệm xử lý. Thao tác cập nhật có thể được ghi vào nhật ký quản trị để phục vụ đối soát.',
      'Nếu thông tin cá nhân hoặc kết quả học tập chưa chính xác, liên hệ Phòng Đào tạo để đối soát. Với yêu cầu liên quan quyền truy cập tài khoản, liên hệ quản trị viên qua kênh chính thức của đơn vị.',
    ],
  },
  support: {
    title: 'Hỗ trợ kỹ thuật',
    paragraphs: [
      'Vấn đề hồ sơ, bảng điểm, chương trình đào tạo và điều kiện OJT: liên hệ Phòng Đào tạo. Vấn đề doanh nghiệp, tiếp nhận thực tập và công bố kết quả: liên hệ Phòng Quan hệ Doanh nghiệp. Vấn đề đăng nhập hoặc quyền tài khoản: liên hệ quản trị viên.',
      'Khi báo lỗi, cung cấp tên màn hình, vai trò, thời điểm, thao tác đã thực hiện và thông báo lỗi; có thể kèm ảnh chụp đã che dữ liệu không cần thiết. Không gửi mật khẩu hoặc mã xác thực.',
      'Nếu nhập dữ liệu bị quá thời gian chờ, tra cứu lại danh sách và trạng thái yêu cầu trước khi nhập lại tệp để tránh thao tác trùng. Với email cấp tài khoản, kiểm tra cả Hộp thư đến và Thư rác.',
    ],
  },
} as const;

export const Footer: React.FC = () => {
  const [active, setActive] = useState<keyof typeof footerContent | null>(null);
  return (
    <>
    <footer className="mt-12 pt-6 pb-8 border-t border-orange-200/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 font-medium">
      <div>© {new Date().getFullYear()} FPT University. All rights reserved.</div>
      <div className="flex flex-wrap items-center gap-6">
        <button type="button" aria-haspopup="dialog" onClick={() => setActive('terms')} className="hover:text-orange-600 transition-colors">
          Điều khoản dịch vụ
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setActive('privacy')} className="hover:text-orange-600 transition-colors">
          Chính sách bảo mật
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setActive('support')} className="hover:text-orange-600 transition-colors">
          Hỗ trợ kỹ thuật
        </button>
      </div>
    </footer>
    {active && <StudentDialog title={footerContent[active].title} onClose={() => setActive(null)}>
      <div className="space-y-4 text-sm leading-7 text-slate-700">
        {footerContent[active].paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
      </div>
      <div className="mt-6 flex justify-end"><button type="button" onClick={() => setActive(null)} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Đóng</button></div>
    </StudentDialog>}
    </>
  );
};

export const DashboardFooter = Footer;
export default Footer;
