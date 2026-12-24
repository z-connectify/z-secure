/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { VaultProvider, useVault } from './context/VaultContext';
import { useTheme } from './hooks/useTheme';
import { ToastStack } from './components/CommonUI';
import { DrivePermissionGate } from './components/DrivePermissionGate';
import { VaultShell } from './components/VaultShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { UnlockPage } from './pages/UnlockPage';
import { AppErrorBoundary } from './components/ErrorBoundary';
import {
  NotFoundPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/LegalPages';
import { VaultDashboardPage } from './pages/VaultDashboardPage';
import { AccountFormPage } from './pages/AccountFormPage';
import { AccountDetailPage } from './pages/AccountDetailPage';
import { CardFormPage, CardsListPage } from './pages/CardsPages';
import { BankDirectoryPage } from './pages/BankDirectoryPage';
import { BackupsPage } from './pages/BackupsPage';
import { SyncHealthPage } from './pages/SyncHealthPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

const FullScreenLoader: React.FC<{ message?: string }> = ({ message = 'Loading z-secure...' }) => (
  <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>
    </div>
  </div>
);

const RequireAuth: React.FC = () => {
  const { authReady, user, drivePermissionDenied } = useVault();
  if (!authReady) return <FullScreenLoader message="Checking session..." />;
  if (!user) return <Navigate to="/auth" replace />;
  if (drivePermissionDenied) return <DrivePermissionGate />;
  return <Outlet />;
};

const RequireUnlockedVault: React.FC = () => {
  const { authReady, user, drivePermissionDenied, isLoadingVault, hasVault, isUnlocked } =
    useVault();
  if (!authReady || isLoadingVault) {
    return <FullScreenLoader message="Preparing encrypted vault..." />;
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (drivePermissionDenied) return <DrivePermissionGate />;
  if (!hasVault) return <Navigate to="/onboarding" replace />;
  if (!isUnlocked) return <Navigate to="/unlock" replace />;
  return <VaultShell />;
};

const AdminRouteWrapper: React.FC = () => {
  const { authReady, isAdmin, user, isUnlocked } = useVault();
  if (!authReady) return <FullScreenLoader message="Verifying access..." />;
  if (!user || !user.emailVerified || !isAdmin) {
    return <AdminPage />;
  }
  if (isUnlocked) {
    return <VaultShell />;
  }
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-8">
        <AdminPage />
      </div>
    </div>
  );
};

const AppShell: React.FC = () => {
  // Ensures dark/light theme preference is synchronized on every route (including public pages)
  useTheme();
  const { toasts, dismissToast } = useVault();

  return (
    <>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/privacy/*" element={<PrivacyPolicyPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/privacy-policy/*" element={<PrivacyPolicyPage />} />
        <Route path="/privacy.html" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/terms/*" element={<TermsPage />} />
        <Route path="/terms-of-service" element={<TermsPage />} />
        <Route path="/terms-of-service/*" element={<TermsPage />} />
        <Route path="/terms.html" element={<TermsPage />} />

        {/* Authenticated Pre-Vault Routes */}
        <Route element={<RequireAuth />}>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/unlock" element={<UnlockPage />} />
        </Route>

        {/* Unlocked Encrypted Vault Routes */}
        <Route path="/vault" element={<RequireUnlockedVault />}>
          <Route index element={<VaultDashboardPage />} />
          <Route path="accounts/new" element={<AccountFormPage />} />
          <Route path="accounts/:id" element={<AccountDetailPage />} />
          <Route path="accounts/:id/edit" element={<AccountFormPage />} />
          <Route path="cards" element={<CardsListPage />} />
          <Route path="cards/new" element={<CardFormPage />} />
          <Route path="cards/:id/edit" element={<CardFormPage />} />
          <Route path="directory" element={<BankDirectoryPage />} />
          <Route path="backups" element={<BackupsPage />} />
          <Route path="sync" element={<SyncHealthPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        {/* Verified Admin Portal */}
        <Route path="/admin" element={<AdminRouteWrapper />}>
          <Route index element={<AdminPage />} />
        </Route>

        {/* 404 Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <BrowserRouter>
          <VaultProvider>
            <AppShell />
          </VaultProvider>
        </BrowserRouter>
      </AppErrorBoundary>
    </MotionConfig>
  );
}
