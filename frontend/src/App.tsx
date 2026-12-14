import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { PageLoader } from "@/components/Skeleton";

<<<<<<< HEAD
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
=======
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import AuthCallbackPage from "@/pages/AuthCallbackPage";

import StudentLayout from "@/components/StudentLayout";
import StudentHomePage from "@/pages/student/StudentHomePage";
import WeeklyGoalsPage from "@/pages/student/WeeklyGoalsPage";
import TodayPage from "@/pages/student/TodayPage";
import WeeklyReportPage from "@/pages/student/WeeklyReportPage";
import MonthlyViewPage from "@/pages/student/MonthlyViewPage";
import LearningsPage from "@/pages/student/LearningsPage";
import HistoryComparePage from "@/pages/student/HistoryComparePage";
import StudentLeaderboardPage from "@/pages/student/StudentLeaderboardPage";
import ProfilePage from "@/pages/student/ProfilePage";

import AdminLayout from "@/components/AdminLayout";
import AdminOverviewPage from "@/pages/admin/AdminOverviewPage";
import AdminCoursesPage from "@/pages/admin/AdminCoursesPage";
import AdminStudentsPage from "@/pages/admin/AdminStudentsPage";
import AdminStudentDetailPage from "@/pages/admin/AdminStudentDetailPage";
import AdminAtRiskPage from "@/pages/admin/AdminAtRiskPage";
import AdminLeaderboardPage from "@/pages/admin/AdminLeaderboardPage";
import AdminReportsPage from "@/pages/admin/AdminReportsPage";
import AdminDisputesPage from "@/pages/admin/AdminDisputesPage";
import AdminSettingsPage from "@/pages/admin/AdminSettingsPage";
import AdminUsersPage from "@/pages/admin/AdminUsersPage";
import AdminMonthlyGoalsPage from "@/pages/admin/AdminMonthlyGoalsPage";
>>>>>>> 5a6d525 (Add the changes in admin dashbaord mentor dashboard)

export default function App() {
  return (
    <BrowserRouter>
<<<<<<< HEAD
      <Suspense fallback={<PageLoader />}>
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
=======
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LoginPage />} />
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
          <Route path="courses" element={<Navigate to="/app" replace />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Admin & Mentor Console Routes */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="courses" element={<AdminCoursesPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="students/:id" element={<AdminStudentDetailPage />} />
          <Route path="at-risk" element={<AdminAtRiskPage />} />
          <Route path="leaderboard" element={<AdminLeaderboardPage />} />
          <Route path="batches" element={<Navigate to="/admin" replace />} />
          <Route path="monthly-goals" element={<AdminMonthlyGoalsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="disputes" element={<AdminDisputesPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
        </Route>
>>>>>>> 5a6d525 (Add the changes in admin dashbaord mentor dashboard)

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
