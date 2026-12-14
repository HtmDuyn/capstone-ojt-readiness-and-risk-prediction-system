import { lazy, useLayoutEffect, type FC } from "react";
import { createBrowserRouter, Navigate, Outlet, useLocation, type RouteObject } from "react-router-dom";
import { GuestRoute, PrivateRoute } from "./PrivateRouter";
import { RouteErrorPage } from "./RouteErrorPage";
import { getMenuByRole } from "@/config";
import LoginPage from "@/pages/auth/LoginPage";
import { FirstPasswordChangePage } from '@/pages/auth/FirstPasswordChangePage';
import type { UserRole } from "@/types/auth.types";

const BaseLayout = lazy(() => import('@/layouts/BaseLayout').then(({ BaseLayout }) => ({ default: BaseLayout })));
const EducationLayout = lazy(() => import('@/layouts/EducationLayout'));

const StudentLayout = lazy(() => import("@/layouts/StudentLayout"));
const EnterpriseLayout = lazy(() => import('@/layouts/EnterpriseLayout'));
const EnterpriseDashboard = lazy(() => import("@/pages/enterprise/EnterpriseDashboard"));
const EnterpriseJobs = lazy(() => import("@/pages/enterprise/EnterpriseJobs"));
const EnterpriseCandidates = lazy(() => import("@/pages/enterprise/EnterpriseCandidates"));
const EnterpriseInterns = lazy(() => import("@/pages/enterprise/EnterpriseInterns"));
const EnterpriseEvaluation = lazy(() => import("@/pages/enterprise/EnterpriseEvaluation"));
const EnterpriseNotifications = lazy(() => import("@/pages/enterprise/EnterpriseNotifications"));
const EnterpriseProfile = lazy(() => import("@/pages/enterprise/EnterpriseProfile"));
const StudentOjtRegistration = lazy(() => import("@/pages/student/StudentOjtRegistration"));
const StudentDashboard = lazy(() => import("@/pages/student/StudentDashboard"));
const StudentAcademicProfile = lazy(() => import("@/pages/student/StudentProfile"));
const StudentOjtRisk = lazy(() => import("@/pages/student/StudentOjtRisk"));
const StudentOJTProgress = lazy(() => import("@/pages/student/StudentOJTProgress"));
const StudentResults = lazy(() => import("@/pages/student/StudentResults"));
const StudentNotifications = lazy(() => import("@/pages/student/StudentNotifications"));
const StudentAccount = lazy(() => import("@/pages/student/StudentAccount"));
const AdminDashboard = lazy(() => import("@/pages/admin/AdminDashboard"));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers"));
const AdminSystemMetrics = lazy(() => import("@/pages/admin/AdminSystemMetrics"));
const AdminAiConfig = lazy(() => import("@/pages/admin/AdminAiConfig"));
const AdminSettings = lazy(() => import("@/pages/admin/AdminSettings"));
const QhdnNotifications = lazy(() => import("@/pages/qhdn/QhdnNotifications"));
const QhdnLayout = lazy(() => import("@/layouts/QhdnLayout"));
const QhdnDashboard = lazy(() => import("@/pages/qhdn/QhdnDashboard"));
const QhdnEnterpriseManagement = lazy(() => import("@/pages/qhdn/QhdnEnterprise"));
const QhdnOjtCoordination = lazy(() => import("@/pages/qhdn/QhdnOjtCoor"));
const QhdnEnterpriseEvaluations = lazy(() => import("@/pages/qhdn/QhdnEvaluations"));
const QhdnRegistrationWindows = lazy(() => import("@/pages/qhdn/QhdnRegistrationWindows"));
const QhdnGradingDeadlinesPage = lazy(() => import("@/pages/qhdn/QhdnGradingDeadlinesPage"));

const ROLE_LABELS: Record<UserRole, string> = {
  student: "Sinh viên",
  admin: "Quản trị viên",
  education: "Phòng Đào tạo",
  enterprise: "Doanh nghiệp",
  qhdn: "Phòng Quan hệ Doanh nghiệp",
};

// Màn hình tạm thời cho các phân hệ chưa có trang nghiệp vụ riêng.
const RolePlaceholderPage: FC<{ role: UserRole }> = ({ role }) => (
  <div className="card-glass p-8 sm:p-12 text-center min-h-[360px] flex flex-col items-center justify-center">
    <div className="w-16 h-16 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center text-2xl font-bold">
      {ROLE_LABELS[role].charAt(0)}
    </div>
    <h1 className="mt-5 text-2xl font-extrabold text-slate-900">
      Cổng {ROLE_LABELS[role]}
    </h1>
    <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
      Phân hệ này đang được hoàn thiện. Bạn đã đăng nhập đúng vai trò và có thể
      sử dụng menu bên trái khi các chức năng được triển khai.
    </p>
  </div>
);

// Các route riêng của sinh viên, đặt chung một layout và một guard quyền truy cập.
const studentRoutes: RouteObject = {
  element: (
    <StudentLayout />
  ),
  children: [
    // Route chính của sinh viên.
    { path: "/student", element: <Navigate to="/student/dashboard" replace /> },
    { path: "/student/dashboard", element: <StudentDashboard /> },
    { path: "/student/academic-profile", element: <StudentAcademicProfile /> },
    { path: "/student/risk-prediction", element: <StudentOjtRisk /> },
    { path: "/student/roadmap-consulting", element: <StudentOjtRisk /> },
    { path: "/student/ojt-registration", element: <StudentOjtRegistration /> },
    { path: "/student/ojt-profile", element: <Navigate to="/student/ojt-registration" replace /> },
    { path: "/student/internship-progress", element: <StudentOJTProgress /> },
    { path: "/student/evaluation-results", element: <StudentResults /> },
    { path: "/student/notifications", element: <StudentNotifications /> },
    { path: "/student/profile", element: <StudentAccount /> },

    // Alias giữ tương thích với các đường dẫn cũ.
    {
      path: "/dashboard",
      element: <Navigate to="/student/dashboard" replace />,
    },
    {
      path: "/dashboard/student",
      element: <Navigate to="/student/dashboard" replace />,
    },
    {
      path: "/dashboard/academic-profile",
      element: <Navigate to="/student/academic-profile" replace />,
    },
    {
      path: "/academic-profile",
      element: <Navigate to="/student/academic-profile" replace />,
    },
    {
      path: "/risk-prediction",
      element: <Navigate to="/student/risk-prediction" replace />,
    },
    {
      path: "/roadmap-consulting",
      element: <Navigate to="/student/roadmap-consulting" replace />,
    },
    {
      path: "/ojt-registration",
      element: <Navigate to="/student/ojt-registration" replace />,
    },
    {
      path: "/ojt-profile",
      element: <Navigate to="/student/ojt-profile" replace />,
    },
    {
      path: "/internship-progress",
      element: <Navigate to="/student/internship-progress" replace />,
    },
    {
      path: "/evaluation-results",
      element: <Navigate to="/student/evaluation-results" replace />,
    },
    {
      path: "/notifications",
      element: <Navigate to="/student/notifications" replace />,
    },
  ],
};

const educationRoutes: RouteObject = {
  element: <PrivateRoute allowedRoles={["education"]} />,

  children: [
    {
      element: <EducationLayout />,

      children: [

        /* =========================
           DASHBOARD
           ========================= */

        {
          path: "/education",
          element: <Navigate to="/education/dashboard" replace />,
        },

        {
          path: "/education/dashboard",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationDashboard")).default }),
        },
        {
          path: "/education/notifications",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationNotifications")).default }),
        },

        /* =========================
           QUẢN LÝ DỮ LIỆU
           ========================= */

        {
          path: "/education/academic-year",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationAcademicYear")).default }),
        },

        {
          path: "/education/student-import",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationStudentImport")).default }),
        },
        {
          path: "/education/student-import/students/:studentId",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationStudentDetail")).default }),
        },

        {
          path: "/education/curriculum-plan",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationCurriculumPlan")).default }),
        },

        {
          path: "/education/ojt-conditions",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationOjtConditions")).default }),
        },
        {
          path: "/education/ojt-policy",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationOjtPolicy")).default }),
        },

        /* =========================
           QUẢN LÝ SINH VIÊN
           ========================= */

        {
          path: "/education/student-progress",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationStudentProgress")).default }),
        },

        {
          path: "/education/student-status",
          element: <Navigate to="/education/student-progress" replace />,
        },
        {
          path: "/education/ojt-final-results",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationOjtFinalResults")).default }),
        },
        {
          path: "/education/grading-criteria",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationGradingCriteria")).default }),
        },

        /* =========================
           ĐỀ XUẤT LỚP HỖ TRỢ TỪ AI
           ========================= */

        {
          path: "/education/ai-class-proposals",
          lazy: async () => ({ Component: (await import("@/pages/education/EducationSupportClassDemand")).default }),
        },
      ],
    },
  ],
};

const routes: RouteObject[] = [
  {
    element: <PrivateRoute />,
    children: [{ path: '/change-password', element: <FirstPasswordChangePage /> }],
  },
  // Route công khai: người đã đăng nhập sẽ được chuyển về dashboard theo role.
  {
    element: <GuestRoute />,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: "/login", element: <LoginPage /> },
    ],
  },

  // Route sinh viên: chỉ tài khoản student được phép truy cập.
  {
    element: <PrivateRoute allowedRoles={["student"]} />,
    children: [studentRoutes],
  },

  // Các role còn lại dùng layout chung và trang tạm trong khi chờ nghiệp vụ.
  {
    element: <PrivateRoute allowedRoles={["admin"]} />,
    children: [
      {
        element: (
          <BaseLayout
            navItems={getMenuByRole("admin")}
            homePath="/admin/dashboard"
          />
        ),
        children: [
          {
            path: "/admin/dashboard",
            element: <AdminDashboard />,
          },
          {
            path: "/admin/profile",
            element: <AdminSettings />,
          },
          {
            path: "/admin/settings",
            element: <Navigate to="/admin/profile" replace />,
          },
          ...getMenuByRole("admin")
            .filter((item) => item.path !== "/admin/dashboard")
            .map((item) => ({
              path: item.path,
              element:
                item.path === "/admin/users" ? (
                  <AdminUsers />
                ) : item.path === "/admin/metrics" ? (
                  <AdminSystemMetrics />
                ) : item.path === "/admin/ai-config" ? (
                  <AdminAiConfig />
                ) : (
                  <RolePlaceholderPage role="admin" />
                ),
            })),
        ],
      },
    ],
  },
  educationRoutes,
  {
    element: <PrivateRoute allowedRoles={["qhdn"]} />,
    children: [
      {
        element: <QhdnLayout />,
        children: [
          { path: "/qhdn", element: <Navigate to="/qhdn/dashboard" replace /> },
          { path: "/qhdn/dashboard", element: <QhdnDashboard /> },
          { path: "/qhdn/profile", element: <AdminSettings variant="qhdn" /> },
          { path: "/qhdn/registration-windows", element: <QhdnRegistrationWindows /> },
          { path: "/qhdn/grading-deadlines", element: <QhdnGradingDeadlinesPage /> },
          { path: "/qhdn/eligible-students", element: <Navigate to="/qhdn/registration-windows" replace /> },
          { path: "/qhdn/handoff", element: <Navigate to="/qhdn/registration-windows" replace /> },
          { path: "/qhdn/enterprises", element: <QhdnEnterpriseManagement /> },
          { path: "/qhdn/enterprises/import", element: <Navigate to="/qhdn/enterprises" replace /> },
          { path: "/qhdn/enterprises/list", element: <Navigate to="/qhdn/enterprises" replace /> },
          { path: "/qhdn/partners", element: <Navigate to="/qhdn/enterprises" replace /> },
          { path: "/qhdn/coordination", element: <QhdnOjtCoordination /> },
          { path: "/qhdn/matching", element: <Navigate to="/qhdn/coordination" replace /> },
          { path: "/qhdn/evaluations", element: <QhdnEnterpriseEvaluations /> },
          { path: "/qhdn/notifications", element: <QhdnNotifications /> },
          { path: "/qhdn/analytics", element: <Navigate to="/qhdn/dashboard" replace /> },
          { path: "/qhdn/interviews", element: <Navigate to="/qhdn/coordination" replace /> },
        ],
      },
    ],
  },
  {
    // Cổng Doanh nghiệp dùng chung EnterpriseLayout. EnterpriseProvider kiểm tra tài khoản và cung cấp hồ sơ cho các trang bên dưới.
    element: <PrivateRoute allowedRoles={["enterprise"]} />,
    children: [
      {
        element: <EnterpriseLayout />,
        children: [
          {
            path: "/enterprise",
            element: <Navigate to="/enterprise/dashboard" replace />,
          },
          // Tổng quan hoạt động, chỉ tiêu còn trống và tiến độ thực tập.
          {
            path: "/enterprise/dashboard",
            element: <EnterpriseDashboard />,
          },
          // Tạo, chỉnh sửa, công bố và xóa tin nháp theo lịch tuyển dụng của QHDN.
          {
            path: "/enterprise/jobs",
            element: <EnterpriseJobs />,
          },
          {
            path: "/enterprise/jobs/deleted",
            element: <Navigate to="/enterprise/jobs" replace />,
          },
          // Xem hồ sơ và CV, kiểm tra chỉ tiêu, tiếp nhận hoặc từ chối sinh viên.
          {
            path: "/enterprise/candidates",
            element: <EnterpriseCandidates />,
          },
          // Giao nhiệm vụ cho thực tập sinh, theo dõi tiến độ và xem bài nộp.
          {
            path: "/enterprise/interns",
            element: <EnterpriseInterns />,
          },
          // Nhập điểm OJT, lưu nháp và xác nhận gửi kết quả đến QHDN.
          {
            path: "/enterprise/evaluation",
            element: <EnterpriseEvaluation />,
          },
          // Xem và cập nhật thông tin doanh nghiệp, người đại diện và liên hệ.
          {
            path: "/enterprise/profile",
            element: <EnterpriseProfile />,
          },
          // Hộp thông báo của tài khoản doanh nghiệp.
          {
            path: "/enterprise/notifications",
            element: <EnterpriseNotifications />,
          },
        ],
      },
    ],
  },

  // URL không tồn tại luôn quay về login thay vì hiển thị trang 404 mặc định.
  {
    path: "*",
    element: <Navigate to="/login" replace />,
  },
];

function PageScrollLayout() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return <Outlet />;
}

export const router = createBrowserRouter([
  { element: <PageScrollLayout />, errorElement: <RouteErrorPage />, children: routes },
]);

export default router;
