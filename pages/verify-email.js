import Link from 'next/link';
import { useRouter } from 'next/router';

export default function VerifyEmail() {
  const { query, isReady } = useRouter();
  const success = query.success === '1';
  const expired = query.error === 'expired';

  // The query string is empty on the first render of a static page; wait for it,
  // otherwise successful users see a flash of "Verification Failed".
  if (!isReady) return null;

  return (
    <div className="min-h-screen flex items-center justify-center px-4
      bg-white dark:bg-gradient-to-r dark:from-gray-800 dark:via-gray-900 dark:to-black">

      <div className="w-full max-w-md rounded-xl shadow-xl p-8 text-center
        bg-white border border-gray-200 dark:bg-gray-800 dark:border-0">

        {success ? (
          <>
            <div className="text-5xl mb-4">✅</div>
            <h1 className="text-2xl font-bold text-green-400 mb-2">Email Verified!</h1>
            <p className="text-sm mb-6 text-gray-600 dark:text-gray-300">
              Your account is now active. You can log in.
            </p>
            <Link href="/login">
              <span className="inline-block px-6 py-2.5 bg-cyan-500 hover:bg-cyan-600 text-white font-semibold rounded-lg transition cursor-pointer">
                Go to Login
              </span>
            </Link>
          </>
        ) : (
          <>
            <div className="text-5xl mb-4">❌</div>
            <h1 className="text-2xl font-bold text-red-400 mb-2">Verification Failed</h1>
            <p className="text-sm mb-6 text-gray-600 dark:text-gray-300">
              {expired
                ? 'This link has expired.'
                : 'This link is invalid or has already been used.'}{' '}
              Log in with your email and password and we&apos;ll send you a new verification link.
            </p>
            <Link href="/login">
              <span className="inline-block px-6 py-2.5 bg-cyan-500 hover:bg-cyan-600 text-white font-semibold rounded-lg transition cursor-pointer">
                Go to Login
              </span>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
