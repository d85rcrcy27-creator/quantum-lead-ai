import { Toaster } from '../sonner.jsx'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '../query-client.js'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from '../PageNotFound.jsx';
import { AuthProvider, useAuth } from '../AuthContext.jsx';
import UserNotRegisteredError from '../UserNotRegisteredError.jsx';
import ScrollToTop from '../ScrollToTop.jsx';
import ProtectedRoute from '../ProtectedRoute.jsx';
import { useEffect } from 'react';
// Add page imports here
import Login from '../Login.jsx';
import Register from '../Register.jsx';
import ForgotPassword from '../ForgotPassword.jsx';
import ResetPassword from '../ResetPassword.jsx';
import AgencyLayout from '../AgencyLayout.jsx';
import Dashboard from '../Dashboard.jsx';
import Engagements from '../Engagements.jsx';
import Vault from '../Vault.jsx';
import Settings from '../Settings.jsx';
import SecuritySettings from '../SecuritySettings.jsx';
import PaymentSuccess from '../PaymentSuccess.jsx';
import PaymentCancelled from '../PaymentCancelled.jsx';
import ProposalAccept from '../ProposalAccept.jsx';
import Concierge from '../Concierge.jsx';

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
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<AgencyLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/engagements" element={<Engagements />} />
          <Route path="/vault" element={<Vault />} />
          <Route path="/concierge" element={<Concierge />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/security-settings" element={<SecuritySettings />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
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
