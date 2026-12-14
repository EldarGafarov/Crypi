import { useState } from 'react';
import Link from 'next/link';

// "Forgot password?" — asks for the account email and requests a reset link.
// The API answers the same whether or not the account exists, so this page always shows
// the same "check your inbox" message after a successful request.
const inputClass =
  'w-full px-4 py-2 rounded-lg border outline-none transition ' +
  'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 ' +
  'text-gray-900 dark:text-white placeholder-gray-400 ' +
  'focus:border-cyan-500 dark:focus:border-cyan-400';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || 'Something went wrong. Please try again.');
      else setSent(true);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-white dark:bg-gray-900">
      <div className="w-full max-w-md p-8 rounded-xl shadow-xl bg-gray-50 dark:bg-gray-800">
        {sent ? (
          <div className="text-center">
            <div className="text-5xl mb-4">📧</div>
            <h2 className="text-2xl font-bold text-cyan-600 dark:text-cyan-400 mb-2">Check your inbox</h2>
            <p className="text-sm mb-2 text-gray-600 dark:text-gray-300">
              If an account exists for <span className="font-semibold text-gray-800 dark:text-white">{email}</span>,
              we&apos;ve sent a link to reset your password.
            </p>
            <p className="text-sm mb-6 text-gray-500 dark:text-gray-400">
              The link works once and expires in 1 hour. Can&apos;t find it? Check your spam folder.
            </p>
            <Link href="/login" className="inline-block px-6 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-lg transition">
              Back to Login
            </Link>
          </div>
        ) : (
          <>
            <h2 className="text-3xl font-bold text-cyan-600 dark:text-cyan-400 text-center mb-2">Forgot password?</h2>
            <p className="text-sm text-center mb-6 text-gray-600 dark:text-gray-300">
              Enter the email you signed up with and we&apos;ll send you a link to choose a new password.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500 text-red-700 dark:text-red-400 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold transition disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send reset link'}
              </button>
            </form>

            <p className="text-center text-sm mt-6 text-gray-600 dark:text-gray-400">
              Remembered it?{' '}
              <Link href="/login" className="text-cyan-700 dark:text-cyan-400 hover:underline font-medium">
                Back to Login
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
