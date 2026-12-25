import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

const LegalShell: React.FC<{
  title: string;
  updated: string;
  alternateLink: { to: string; label: string };
  children: React.ReactNode;
}> = ({ title, updated, alternateLink, children }) => (
  <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#050810] text-slate-900 dark:text-slate-100 transition-colors duration-200">
    <header className="border-b border-slate-200 dark:border-white/8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="min-h-[38px] px-3.5 inline-flex items-center gap-2 rounded-[10px] border border-slate-200 dark:border-white/12 bg-white dark:bg-[#10141D] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Return Home
        </Link>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <Link
            to={alternateLink.to}
            className="hover:text-slate-900 dark:hover:text-white underline-offset-4 hover:underline"
          >
            {alternateLink.label}
          </Link>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">Updated {updated}</span>
          <ThemeToggleButton />
        </div>
      </div>
    </header>
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {children}
      </div>
    </main>
    <footer className="border-t border-slate-200 dark:border-white/8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>z-secure · Client-side AES-256-GCM zero-knowledge vault</span>
        <div className="flex items-center gap-3">
          <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">
            Privacy Policy
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">
            Terms of Service
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/" className="hover:text-slate-900 dark:hover:text-white">
            Home
          </Link>
        </div>
      </div>
    </footer>
  </div>
);

export const PrivacyPolicyPage: React.FC = () => (
  <LegalShell
    title="Privacy Policy"
    updated="December 24, 2026"
    alternateLink={{ to: '/terms', label: 'Terms of Service' }}
  >
    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        1. Zero-Knowledge Vault Architecture
      </h2>
      <p className="mt-2">
        z-secure (<code>https://z-secure.info</code>) encrypts your banking account details,
        credentials, cards, and personal notes inside your browser using the Web Crypto API
        (AES-256-GCM with PBKDF2-HMAC-SHA-256 key wrapping and HMAC-SHA-256 envelope integrity
        verification) before data is saved to browser IndexedDB or uploaded to your personal Google
        Drive. The operator never receives, accesses, or stores your plaintext banking credentials,
        Master PIN/passphrase, Master Encryption Key, or 256-bit Recovery Key.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        2. Minimal Data Stored in Firebase Firestore
      </h2>
      <p className="mt-2">
        Firebase Authentication handles account sign-in (Google Sign-In or passwordless email link).
        Cloud Firestore stores strictly two minimal owner-scoped records per verified user:
      </p>
      <ul className="mt-2 list-disc pl-5 space-y-1.5">
        <li>
          <strong>Member Directory Record (<code>members/{'{uid}'}</code>):</strong>{' '}
          <code>displayName</code> and server-assigned <code>joinedAt</code> timestamp only.
        </li>
        <li>
          <strong>Sync Version Pointer (<code>syncMeta/{'{uid}'}</code>):</strong> monotonic
          integer <code>version</code> and server UTC <code>updatedAt</code> timestamp used solely
          for optimistic concurrency control across devices and tabs.
        </li>
      </ul>
      <p className="mt-2">
        Zero banking data, account numbers, passwords, card details, emails, Google Drive file IDs,
        or encryption keys are stored in Firestore.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        3. Google Drive Integration &amp; Least-Privilege Scopes
      </h2>
      <p className="mt-2">
        With your explicit consent, z-secure requests only the narrow, non-sensitive{' '}
        <code>https://www.googleapis.com/auth/drive.file</code> OAuth scope. This grants access
        exclusively to the encrypted <code>z-secure/</code> folder and files created by z-secure in
        your own Google Drive—never to your other Google Drive files. Google OAuth access tokens are
        held strictly in volatile browser memory (RAM) and are never persisted to{' '}
        <code>localStorage</code>, <code>sessionStorage</code>, cookies, or IndexedDB.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        4. Google API Services User Data Policy (Limited Use)
      </h2>
      <p className="mt-2">
        z-secure&apos;s use and transfer to any other app of information received from Google APIs
        will adhere to the{' '}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-600 dark:text-emerald-400 underline underline-offset-4"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Specifically, z-secure uses Google Drive API
        access solely to read, write, back up, and delete your encrypted vault files at your
        direction. Google user data is never sold, used for advertising, transferred to third-party
        brokers, used to train AI/ML models, or read by humans.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        5. Local Storage, Analytics &amp; Independent Deletion
      </h2>
      <p className="mt-2">
        z-secure embeds no third-party advertising trackers, behavioral analytics, or
        secret-capturing telemetry. An encrypted copy of your vault is cached locally in browser
        IndexedDB for offline access and crash recovery. You can independently revoke Google Drive
        access from your Google Account permissions page, disconnect Drive, clear your local
        encrypted browser cache, delete your remote <code>z-secure/</code> folder in Google Drive,
        or remove your Firestore directory entry inside Settings at any time.
      </p>
    </section>
  </LegalShell>
);

export const TermsPage: React.FC = () => (
  <LegalShell
    title="Terms of Service"
    updated="December 24, 2026"
    alternateLink={{ to: '/privacy', label: 'Privacy Policy' }}
  >
    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        1. Personal Vault &amp; Non-PCI-DSS Notice
      </h2>
      <p className="mt-2">
        z-secure is provided as a personal encrypted credential manager. It is <strong>not</strong>{' '}
        a payment processor and is <strong>not</strong> certified for PCI DSS compliance. High-risk
        card fields (CVV and ATM PIN) are excluded by default, require explicit opt-in with risk
        acknowledgement, and are unconditionally omitted from previews, search, Safe Share, and
        printable sheets.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        2. User Responsibility for Keys &amp; Backups
      </h2>
      <p className="mt-2">
        Because z-secure cannot access or reset your encryption keys, losing both your Master
        PIN/Passphrase and your 256-bit Recovery Key—or forgetting your credential while Paranoid
        Mode is enabled—will result in permanent, irreversible loss of access to your encrypted
        vault. You are responsible for storing your Recovery Key and periodic <code>.zsecure</code>{' '}
        backups safely offline.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        3. Acceptable Use &amp; Third-Party Services
      </h2>
      <p className="mt-2">
        Your encrypted vault storage relies on your own Google Drive account and is subject to
        Google&apos;s Terms of Service and storage quotas. You agree not to misuse z-secure to store
        unlawful content, attempt to bypass authentication or security rules, or interfere with the
        hosting infrastructure.
      </p>
    </section>

    <section>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
        4. Security Boundaries &amp; Pre-Commercial Notice
      </h2>
      <p className="mt-2">
        Client-side encryption cannot protect secrets against a compromised operating system,
        malicious browser extensions, OS-level clipboard history managers, or physical
        shoulder-surfing while the vault is unlocked. A six-digit PIN has limited entropy against
        offline guessing if an encrypted vault file is copied; users requiring stronger offline
        resistance should enable Passphrase Mode. Before broad commercial distribution, operators
        must obtain independent legal and security review.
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
