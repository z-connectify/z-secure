import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle } from 'lucide-react';

const LegalShell: React.FC<{ title: string; updated: string; children: React.ReactNode }> = ({
  title,
  updated,
  children,
}) => (
  <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100">
    <header className="border-b border-slate-200 dark:border-white/8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          z-secure
        </Link>
        <span className="text-xs text-slate-500">Updated {updated}</span>
      </div>
    </header>
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {children}
      </div>
    </main>
  </div>
);

export const PrivacyPolicyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" updated="December 17, 2026">
    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        1. Zero-Knowledge Vault Architecture
      </h2>
      <p className="mt-2">
        z-secure (<code>z-secure.info</code>) encrypts your banking account details, credentials,
        cards, and personal notes inside your browser using the Web Crypto API (AES-256-GCM) before
        data is persisted to browser IndexedDB or uploaded to your personal Google Drive. The
        application operator never receives or stores your plaintext banking credentials, Master
        PIN/passphrase, Master Encryption Key, or Recovery Secret.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        2. Minimal Data Stored in Firebase Firestore
      </h2>
      <p className="mt-2">
        When you create an account, Firebase Authentication handles sign-in and z-secure stores only
        a minimal member directory record containing your <code>displayName</code> and{' '}
        <code>joinedAt</code> timestamp. No banking credentials, encryption keys, or vault files are
        stored in Firestore.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        3. Google Drive Integration &amp; Scopes
      </h2>
      <p className="mt-2">
        With your explicit consent, z-secure requests the narrow{' '}
        <code>https://www.googleapis.com/auth/drive.file</code> scope to create and synchronize an
        encrypted <code>z-secure/</code> folder inside your own Google Drive. Google OAuth access
        tokens are kept exclusively in volatile browser memory and cleared on sign-out.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        4. Analytics, Dependencies &amp; Deletion
      </h2>
      <p className="mt-2">
        z-secure does not embed third-party advertising trackers or secret-capturing telemetry.
        Infrastructure relies on your browser runtime, Google Firebase, Google Drive APIs, and the
        static web host. You may independently clear your local encrypted browser cache, delete the
        remote <code>z-secure/</code> folder in Google Drive, or remove your member directory entry
        from Settings at any time.
      </p>
    </section>
  </LegalShell>
);

export const TermsPage: React.FC = () => (
  <LegalShell title="Terms of Service" updated="December 17, 2026">
    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        1. Personal Vault &amp; Non-PCI-DSS Notice
      </h2>
      <p className="mt-2">
        z-secure is provided as a personal encrypted credential manager. It is <strong>not</strong>{' '}
        a payment processor and is <strong>not</strong> certified for PCI DSS compliance. High-risk
        card fields (CVV and ATM PIN) are excluded by default and remain optional solely at your own
        risk.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        2. User Responsibility for Keys &amp; Backups
      </h2>
      <p className="mt-2">
        Because z-secure cannot access your encryption keys, losing both your Master PIN/Passphrase
        and your 256-bit Recovery Key—or forgetting your credential while Paranoid Mode is
        active—will result in permanent, irreversible loss of access to your encrypted vault.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        3. Security Boundaries &amp; Pre-Commercial Notice
      </h2>
      <p className="mt-2">
        Client-side encryption cannot protect secrets against a compromised operating system,
        malicious browser extensions, or physical shoulder-surfing. A six-digit PIN has limited
        entropy against offline guessing; users requiring stronger offline protection should enable
        Passphrase Mode. Before broad commercial distribution, operators must obtain independent
        legal and security review.
      </p>
    </section>
  </LegalShell>
);

export const NotFoundPage: React.FC = () => (
  <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
    <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-8 text-center">
      <p className="font-mono text-sm text-emerald-600 dark:text-emerald-400">404</p>
      <h1 className="mt-2 font-display text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        The route you requested does not exist in z-secure.
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <Link
          to="/"
          className="min-h-[44px] px-4 inline-flex items-center rounded-[10px] border border-slate-200 dark:border-white/10 text-sm font-medium"
        >
          Return Home
        </Link>
        <Link
          to="/vault"
          className="min-h-[44px] px-4 inline-flex items-center rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
        >
          Open Vault
        </Link>
      </div>
    </div>
  </div>
);

interface ErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentionally omit logging decrypted vault state or secrets
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141D] p-8 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
            <h1 className="mt-4 font-display text-xl font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              An unexpected error occurred. For your privacy, reload the page to lock your session
              and return safely.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="mt-6 min-h-[44px] px-5 rounded-[10px] bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
            >
              Lock &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
