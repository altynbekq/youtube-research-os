// apps/web/src/app/App.tsx
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/hooks/use-auth-store.js';
import { AppLayout } from '@/shared/components/layout/AppLayout.js';
import { AuthLayout } from '@/shared/components/layout/AuthLayout.js';

// Lazy-loaded feature pages
import { lazy, Suspense } from 'react';
import { PageLoader } from '@/shared/components/ui/PageLoader.js';

const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage.js'));
const DashboardPage = lazy(() => import('@/features/dashboard/pages/DashboardPage.js'));
const ChannelAnalysisPage = lazy(() => import('@/features/channel-analysis/pages/ChannelAnalysisPage.js'));
const ChannelDetailPage = lazy(() => import('@/features/channel-analysis/pages/ChannelDetailPage.js'));
const ContentIdeasPage = lazy(() => import('@/features/content-ideas/pages/ContentIdeasPage.js'));
const ScriptGeneratorPage = lazy(() => import('@/features/script-generator/pages/ScriptGeneratorPage.js'));
const KnowledgeBasePage = lazy(() => import('@/features/knowledge-base/pages/KnowledgeBasePage.js'));
const SettingsPage = lazy(() => import('@/features/settings/pages/SettingsPage.js'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Auth routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>

        {/* Protected app routes */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/channels" element={<ChannelAnalysisPage />} />
          <Route path="/channels/:channelId" element={<ChannelDetailPage />} />
          <Route path="/ideas" element={<ContentIdeasPage />} />
          <Route path="/scripts" element={<ScriptGeneratorPage />} />
          <Route path="/knowledge-base" element={<KnowledgeBasePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
