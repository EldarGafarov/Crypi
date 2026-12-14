import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

// Opened from the link in the password reset email: /reset-password?token=...
// Asks for the new password twice, then sends it with the token to /api/auth/reset-password.
const inputClass =
  'w-full px-4 py-2 rounded-lg border outline-none transition ' +
  'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 ' +
  'text-gray-900 dark:text-white placeholder-gray-400 ' +
  'focus:border-cyan-500 dark:focus:border-cyan-400';

const buttonClass =
  'inline-block px-6 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-lg transition';

export default function ResetPassword() {
  const { query, isReady } = useRouter();
  const token = typeof query.token === 'string' ? query.token : '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [invalidLink, setInvalidLink] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) return setError('Password must be at least 6 characters');
    if (password !== confirm) return setError("The two passwords don't match");

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (res.ok) setDone(true);
      else if (data.invalidLink) setInvalidLink(true);
      else setError(data.error || 'Something went wrong. Please try again.');
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    }
    setLoading(false);
  };

  // The query string is empty on the first render of a static page; wait for it
  if (!isReady) return null;

  let content;
  if (done) {
    content = (
      <div className="text-center">
        <div className="text-5xl mb-4">✅</div>
        <h2 className="text-2xl font-bold text-green-600 dark:text-green-400 mb-2">Password changed</h2>
        <p className="text-sm mb-6 text-gray-600 dark:text-gray-300">
          You&apos;ve been logged out on all devices. Log in with your new password.
        </p>
        <Link href="/login" className={buttonClass}>Go to Login</Link>
      </div>
    );
  } else if (!token || invalidLink) {
    content = (
      <div className="text-center">
        <div className="text-5xl mb-4">❌</div>
        <h2 className="text-2xl font-bold text-red-600 dark:text-red-400 mb-2">Link not valid</h2>
        <p className="text-sm mb-6 text-gray-600 dark:text-gray-300">
          This reset link is invalid, has already been used, or has expired (links last 1 hour).
          You can ask for a new one.
        </p>
        <Link href="/forgot-password" className={buttonClass}>Request a new link</Link>
      </div>
    );
  } else {
    content = (
      <>
        <h2 className="text-3xl font-bold text-cyan-600 dark:text-cyan-400 text-center mb-6">Choose a new password</h2>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500 text-red-700 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              New password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              autoFocus
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 characters"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm" className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Repeat new password
            </label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Type it again"
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold transition disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Change password'}
          </button>
        </form>
      </>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-white dark:bg-gray-900">
      {/* The reset token is in this page's address; don't pass it on to other sites */}
      <Head>
        <meta name="referrer" content="no-referrer" />
      </Head>
      <div className="w-full max-w-md p-8 rounded-xl shadow-xl bg-gray-50 dark:bg-gray-800">
        {content}
      </div>
    </div>
  );
}
