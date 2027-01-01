import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';

// Internal routes (dashboard, engagements, vault/Stripe wallet, assets,
// concierge, settings) are owner/admin only. Customers and anonymous
// visitors must never see Stripe balance, wallet, vault, ledger, or
// internal jobs data. Server-side gates (RLS owner-or-admin and the
// sync-stripe-wallet edge function) remain the enforcement of record;
// this gate keeps the internal UI itself out of customer view.
// Owner login emails are SHA-256 hashed (same allowlist as
// supabase/functions/sync-stripe-wallet) so the public repo does not
// publish the addresses. profiles.role === 'admin' is also allowed.
const OWNER_EMAIL_SHA256 = [
  '39a7d8aa34cd163984531abe342fa52ca7d930f37e5786e880e7ed41d49b54fc',
  '183b114a5eabaadba57cd12dbb86910690f8c960da3306abedea06939261b912',
];

async function isOwnerOrAdmin(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const email = String(user.email || '').trim().toLowerCase();
  if (!email || !window.crypto?.subtle) return false;
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return OWNER_EMAIL_SHA256.includes(hex);
}

const DefaultFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
  </div>
);

export default function ProtectedRoute({ fallback = <DefaultFallback />, unauthenticatedElement }) {
  const { user, isAuthenticated, isLoadingAuth, authChecked, authError, checkUserAuth, logout } = useAuth();
  const [ownerChecked, setOwnerChecked] = useState(false);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!authChecked && !isLoadingAuth) {
      checkUserAuth();
    }
  }, [authChecked, isLoadingAuth, checkUserAuth]);

  useEffect(() => {
    let cancelled = false;
    if (isAuthenticated) {
      isOwnerOrAdmin(user).then((ok) => {
        if (!cancelled) {
          setAllowed(ok);
          setOwnerChecked(true);
        }
      });
    } else {
      setAllowed(false);
      setOwnerChecked(false);
    }
    return () => { cancelled = true; };
  }, [isAuthenticated, user]);

  if (isLoadingAuth || !authChecked) {
    return fallback;
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    }
    return unauthenticatedElement;
  }

  if (!isAuthenticated) {
    return unauthenticatedElement;
  }

  if (!ownerChecked) {
    return fallback;
  }

  if (!allowed) {
    return (
      <div className="fixed inset-0 flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-4">
          <h1 className="text-xl font-semibold">This area is for the business owner</h1>
          <p className="text-sm text-muted-foreground">
            Customer pages, pricing, and the demo are public — internal
            account pages are not part of the customer view.
          </p>
          <p className="space-x-4">
            <a className="underline" href="/welcome">See pricing</a>
            <a className="underline" href="/demo-review">View the demo</a>
          </p>
          <button className="underline text-sm" onClick={() => logout()}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
