import { Toaster } from "./sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from '@/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from '@/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import { useEffect } from 'react';
// Add page imports here
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import AgencyLayout from '@/components/AgencyLayout';
import Dashboard from '@/Dashboard';
import Engagements from '@/Engagements';
import Vault from '@/Vault';
import Assets from '@/Assets';
import Settings from '@/Settings';
import SecuritySettings from '@/SecuritySettings';
import PaymentSuccess from '@/PaymentSuccess';
import PaymentCancelled from '@/PaymentCancelled';
import ProposalAccept from '@/ProposalAccept';
import Concierge from '@/pages/Concierge';

function useDarkModeSync() {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
}

const AuthenticatedApp = () => {
  useDarkModeSync();
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/payment-success" element={<PaymentSuccess />} />
      <Route path="/payment-cancelled" element={<PaymentCancelled />} />
      <Route path="/proposal-accept" element={<ProposalAccept />} />
      <Route path="/" element={<CustomerHome />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<AgencyLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/engagements" element={<Engagements />} />
          <Route path="/vault" element={<Vault />} />
          <Route path="/assets" element={<Assets />} />
          <Route path="/concierge" element={<Concierge />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/security-settings" element={<SecuritySettings />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

// Customer root: the static offer page. Internal dashboard lives at
// /dashboard behind the owner/admin gate, out of customer view.
const CustomerHome = () => {
  useEffect(() => { window.location.replace('/welcome'); }, []);
  return null;
};

function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
