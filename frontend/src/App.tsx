import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LandingPage from "@/pages/LandingPage";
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
import CoursesPage from "@/pages/student/CoursesPage";

import AdminLayout from "@/components/AdminLayout";
import AdminOverviewPage from "@/pages/admin/AdminOverviewPage";
import AdminStudentsPage from "@/pages/admin/AdminStudentsPage";
import AdminStudentDetailPage from "@/pages/admin/AdminStudentDetailPage";
import AdminAtRiskPage from "@/pages/admin/AdminAtRiskPage";
import AdminLeaderboardPage from "@/pages/admin/AdminLeaderboardPage";
import AdminBatchesPage from "@/pages/admin/AdminBatchesPage";
import AdminReportsPage from "@/pages/admin/AdminReportsPage";
import AdminDisputesPage from "@/pages/admin/AdminDisputesPage";
import AdminSettingsPage from "@/pages/admin/AdminSettingsPage";
import AdminUsersPage from "@/pages/admin/AdminUsersPage";
import AdminMonthlyGoalsPage from "@/pages/admin/AdminMonthlyGoalsPage";

export default function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
