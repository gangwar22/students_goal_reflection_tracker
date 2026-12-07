import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";

const LandingPage = lazy(() => import("@/pages/LandingPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/ForgotPasswordPage"));
const AuthCallbackPage = lazy(() => import("@/pages/AuthCallbackPage"));
const StudentLayout = lazy(() => import("@/components/StudentLayout"));
const StudentHomePage = lazy(() => import("@/pages/student/StudentHomePage"));
const WeeklyGoalsPage = lazy(() => import("@/pages/student/WeeklyGoalsPage"));
const TodayPage = lazy(() => import("@/pages/student/TodayPage"));
const WeeklyReportPage = lazy(() => import("@/pages/student/WeeklyReportPage"));
const MonthlyViewPage = lazy(() => import("@/pages/student/MonthlyViewPage"));
const LearningsPage = lazy(() => import("@/pages/student/LearningsPage"));
const HistoryComparePage = lazy(() => import("@/pages/student/HistoryComparePage"));
const StudentLeaderboardPage = lazy(() => import("@/pages/student/StudentLeaderboardPage"));
const ProfilePage = lazy(() => import("@/pages/student/ProfilePage"));
const CoursesPage = lazy(() => import("@/pages/student/CoursesPage"));
const AdminLayout = lazy(() => import("@/components/AdminLayout"));
const AdminOverviewPage = lazy(() => import("@/pages/admin/AdminOverviewPage"));
const AdminStudentsPage = lazy(() => import("@/pages/admin/AdminStudentsPage"));
const AdminStudentDetailPage = lazy(() => import("@/pages/admin/AdminStudentDetailPage"));
const AdminAtRiskPage = lazy(() => import("@/pages/admin/AdminAtRiskPage"));
const AdminLeaderboardPage = lazy(() => import("@/pages/admin/AdminLeaderboardPage"));
const AdminBatchesPage = lazy(() => import("@/pages/admin/AdminBatchesPage"));
const AdminReportsPage = lazy(() => import("@/pages/admin/AdminReportsPage"));
const AdminDisputesPage = lazy(() => import("@/pages/admin/AdminDisputesPage"));
const AdminSettingsPage = lazy(() => import("@/pages/admin/AdminSettingsPage"));
const AdminUsersPage = lazy(() => import("@/pages/admin/AdminUsersPage"));
const AdminMonthlyGoalsPage = lazy(() => import("@/pages/admin/AdminMonthlyGoalsPage"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center" role="status">
            Loading ReflectAI...
          </div>
        }
      >
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          {/* Student Portal Routes */}
          <Route path="/app" element={<StudentLayout />}>
            <Route index element={<StudentHomePage />} />
            <Route path="weekly-goals" element={<WeeklyGoalsPage />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="reports" element={<WeeklyReportPage />} />
            <Route path="monthly" element={<MonthlyViewPage />} />
            <Route path="learnings" element={<LearningsPage />} />
            <Route path="history" element={<HistoryComparePage />} />
            <Route path="leaderboard" element={<StudentLeaderboardPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          {/* Admin & Mentor Console Routes */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="students" element={<AdminStudentsPage />} />
            <Route path="students/:id" element={<AdminStudentDetailPage />} />
            <Route path="at-risk" element={<AdminAtRiskPage />} />
            <Route path="leaderboard" element={<AdminLeaderboardPage />} />
            <Route path="batches" element={<AdminBatchesPage />} />
            <Route path="monthly-goals" element={<AdminMonthlyGoalsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="disputes" element={<AdminDisputesPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="users" element={<AdminUsersPage />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
