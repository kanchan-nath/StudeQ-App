import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { RouteErrorPage } from "./errors/components/ErrorPage.jsx";
import useLoader from "./ContextApi/useLoader.js";
import WorkspaceProvider from "./ContextApi/WorkspaceProvider.jsx";
import AnalyticsTracker from "./components/AnalyticsTracker.jsx";

import "../src/index.css";
import "./pages/styles/global.css";

import Register from "./pages/Register.jsx";
import Login from "./pages/Login.jsx";
import VerifyOtp from "./pages/VerifyOtp.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AuthLayout from "./components/layouts/AuthLayout.jsx";
import AppShell from "./components/layouts/AppShell.jsx";

// Synchronized Academic Violet Studio Pages (Batches 1-8)
const OnboardingPage = lazy(() => import("./pages/workspace/OnboardingPage.jsx"));
const DashboardPage = lazy(() => import("./pages/workspace/DashboardPage.jsx"));
const CaptureSearchPage = lazy(() => import("./pages/workspace/CaptureSearchPage.jsx"));
const NotesStudioPage = lazy(() => import("./pages/workspace/NotesStudioPage.jsx"));
const RagNotebookPage = lazy(() => import("./pages/workspace/RagNotebookPage.jsx"));
const FlashcardsStudioPage = lazy(() => import("./pages/workspace/FlashcardsStudioPage.jsx"));
const QuizzesStudioPage = lazy(() => import("./pages/workspace/QuizzesStudioPage.jsx"));
const PlanningStudioPage = lazy(() => import("./pages/workspace/PlanningStudioPage.jsx"));
const CollabBillingPage = lazy(() => import("./pages/workspace/CollabBillingPage.jsx"));
const SettingsHubPage = lazy(() => import("./pages/workspace/SettingsHubPage.jsx"));
const OAuthConsentPage = lazy(() => import("./pages/workspace/OAuthConsentPage.jsx"));
const ErrorStatesPage = lazy(() => import("./pages/workspace/ErrorStatesPage.jsx"));

const SuspenseLoader = () => {
  const { show, hide } = useLoader();
  useEffect(() => {
    show("Loading workspace...");
    return () => hide();
  }, [show, hide]);
  return null;
};

const isDevPreview =
  import.meta.env.DEV &&
  import.meta.env.MODE !== "test" &&
  import.meta.env.VITE_BYPASS_AUTH === "true";

const App = () => {
  return (
    <WorkspaceProvider>
      <AnalyticsTracker />
      <Suspense fallback={<SuspenseLoader />}>
        <Routes>
          <Route
            path="/"
            element={<Navigate to={isDevPreview ? "/dashboard" : "/login"} replace />}
          />
          <Route element={<AuthLayout />}>
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route path="/verify-email" element={<VerifyOtp />} />
            <Route path="/reset-password" element={<ResetPassword />} />
          </Route>
          <Route path="/shared/notes/:token" element={<NotesStudioPage forceView="shared" />} />

          <Route
            element={<ProtectedRoute component={<AppShell />} />}
            errorElement={<RouteErrorPage />}
          >
            {/* Batch 1: Onboarding, Command Dashboard, Capture & Search */}
            <Route path="/onboarding" element={<ProtectedRoute component={<OnboardingPage />} />} />
            <Route path="/dashboard" element={<ProtectedRoute component={<DashboardPage />} />} />
            <Route path="/capture" element={<ProtectedRoute component={<CaptureSearchPage />} />} />
            <Route path="/search" element={<ProtectedRoute component={<CaptureSearchPage />} />} />
            <Route path="/search/:tab" element={<ProtectedRoute component={<CaptureSearchPage />} />} />

            {/* Batch 2: Notes Directory, Active Note Studio & Mind Maps */}
            <Route path="/notes" element={<ProtectedRoute component={<NotesStudioPage />} />} />
            <Route path="/notes/new" element={<ProtectedRoute component={<NotesStudioPage forceView="new" />} />} />
            <Route path="/notes/:id" element={<ProtectedRoute component={<NotesStudioPage forceView="detail" />} />} />
            <Route path="/notes/:id/edit" element={<ProtectedRoute component={<NotesStudioPage forceView="edit" />} />} />
            <Route path="/notes/:id/mindmap" element={<ProtectedRoute component={<NotesStudioPage forceView="mindmap" />} />} />

            {/* Batch 3: Source-Cited RAG Notebooks & Dual-Host AI Podcasts (+ legacy aliases) */}
            <Route path="/rag" element={<ProtectedRoute component={<RagNotebookPage />} />} />
            <Route path="/rag/:id" element={<ProtectedRoute component={<RagNotebookPage forceMode="detail" />} />} />
            <Route path="/notebook" element={<ProtectedRoute component={<RagNotebookPage />} />} />
            <Route path="/notebook/:id" element={<ProtectedRoute component={<RagNotebookPage forceMode="detail" />} />} />
            <Route path="/pdf-summary" element={<ProtectedRoute component={<RagNotebookPage forceMode="detail" />} />} />
            <Route path="/tutor" element={<ProtectedRoute component={<RagNotebookPage forceMode="detail" />} />} />
            <Route path="/podcasts" element={<ProtectedRoute component={<RagNotebookPage forceMode="podcast" />} />} />
            <Route path="/podcasts/:id" element={<ProtectedRoute component={<RagNotebookPage forceMode="podcast" />} />} />

            {/* Batch 4: FSRS Flashcards, Creation Studio, Runner & Image Occlusion */}
            <Route path="/flashcards" element={<ProtectedRoute component={<FlashcardsStudioPage />} />} />
            <Route path="/flashcards/new" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="builder" />} />} />
            <Route path="/flashcards/create" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="builder" />} />} />
            <Route path="/flashcards/create/:mode" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="builder" />} />} />
            <Route path="/flashcards/:id/study" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="runner" />} />} />
            <Route path="/flashcards/viewer/:id" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="runner" />} />} />
            <Route path="/flashcards/occlusion" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="occlusion" />} />} />
            <Route path="/image-analyzer" element={<ProtectedRoute component={<FlashcardsStudioPage forceView="occlusion" />} />} />

            {/* Batch 5: Adaptive Quizzes, Timed Simulator & Remediation (+ legacy /quiz aliases) */}
            <Route path="/quizzes" element={<ProtectedRoute component={<QuizzesStudioPage />} />} />
            <Route path="/quizzes/new" element={<ProtectedRoute component={<QuizzesStudioPage forceView="create" />} />} />
            <Route path="/quizzes/:id/run" element={<ProtectedRoute component={<QuizzesStudioPage forceView="run" />} />} />
            <Route path="/quizzes/:id/results" element={<ProtectedRoute component={<QuizzesStudioPage forceView="results" />} />} />
            <Route path="/quiz" element={<ProtectedRoute component={<QuizzesStudioPage />} />} />
            <Route path="/quiz/create" element={<ProtectedRoute component={<QuizzesStudioPage forceView="create" />} />} />
            <Route path="/quiz/upload" element={<ProtectedRoute component={<QuizzesStudioPage forceView="create" />} />} />
            <Route path="/quiz/text" element={<ProtectedRoute component={<QuizzesStudioPage forceView="create" />} />} />
            <Route path="/quiz/types" element={<ProtectedRoute component={<QuizzesStudioPage forceView="create" />} />} />
            <Route path="/quiz/history" element={<ProtectedRoute component={<QuizzesStudioPage />} />} />
            <Route path="/quiz/take/:id" element={<ProtectedRoute component={<QuizzesStudioPage forceView="run" />} />} />
            <Route path="/quiz/results/:id" element={<ProtectedRoute component={<QuizzesStudioPage forceView="results" />} />} />

            {/* Batch 6: Timetable, AI Exam Plans & Mastery Analytics / DOI Search */}
            <Route path="/timetable" element={<ProtectedRoute component={<PlanningStudioPage activeSection="timetable" />} />} />
            <Route path="/time-table" element={<ProtectedRoute component={<PlanningStudioPage activeSection="timetable" />} />} />
            <Route path="/time-table/*" element={<ProtectedRoute component={<PlanningStudioPage activeSection="timetable" />} />} />
            <Route path="/exam-plan" element={<ProtectedRoute component={<PlanningStudioPage activeSection="exam-plan" />} />} />
            <Route path="/scheduler" element={<ProtectedRoute component={<PlanningStudioPage activeSection="exam-plan" />} />} />
            <Route path="/scheduler/generate-plan" element={<ProtectedRoute component={<PlanningStudioPage activeSection="exam-plan" />} />} />
            <Route path="/event-scheduling" element={<ProtectedRoute component={<PlanningStudioPage activeSection="exam-plan" />} />} />
            <Route path="/event-scheduling/*" element={<ProtectedRoute component={<PlanningStudioPage activeSection="exam-plan" />} />} />
            <Route path="/analytics" element={<ProtectedRoute component={<PlanningStudioPage activeSection="analytics" />} />} />

            {/* Batch 7: Collaborative Study Rooms, Live Quiz Battle & Billing / Account */}
            <Route path="/rooms" element={<ProtectedRoute component={<CollabBillingPage forceView="rooms" />} />} />
            <Route path="/rooms/join/:code" element={<ProtectedRoute component={<CollabBillingPage forceView="join" />} />} />
            <Route path="/rooms/:roomId" element={<ProtectedRoute component={<CollabBillingPage forceView="rooms" />} />} />
            <Route path="/rooms/:roomId/battle" element={<ProtectedRoute component={<CollabBillingPage forceView="battle" />} />} />
            <Route path="/study-room" element={<ProtectedRoute component={<CollabBillingPage forceView="rooms" />} />} />
            <Route path="/study-room/join/:code" element={<ProtectedRoute component={<CollabBillingPage forceView="join" />} />} />
            <Route path="/study-room/:roomId" element={<ProtectedRoute component={<CollabBillingPage forceView="rooms" />} />} />
            <Route path="/settings" element={<ProtectedRoute component={<SettingsHubPage defaultSection="profile" />} />} />
            <Route path="/settings/:section" element={<ProtectedRoute component={<SettingsHubPage defaultSection="profile" />} />} />
            <Route path="/oauth/consent" element={<ProtectedRoute component={<OAuthConsentPage />} />} />
            <Route path="/upgrade" element={<ProtectedRoute component={<SettingsHubPage defaultSection="billing" />} />} />

            {/* Batch 8: Resilient Error & State Recovery Console + Unknown Route Guard */}
            <Route path="/error-studio" element={<ProtectedRoute component={<ErrorStatesPage />} />} />
            <Route path="*" element={<ProtectedRoute component={<ErrorStatesPage />} />} />
          </Route>
        </Routes>
      </Suspense>
    </WorkspaceProvider>
  );
};

export default App;
