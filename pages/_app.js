//ensures the theme (light/dark) is applied globally across the app.
import "@/styles/globals.css";
import Head from 'next/head';
import { useRouter } from 'next/router';
import Header from '@/components/header';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider } from '@/context/AuthContext';

// Browser tab titles, one per page, in the form "Dashboard – Crypi".
// The same text is used for bookmarks, browser history, Google results and link previews.
// Set here (not in each page) so pages that show a loading state still get their title.
const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/wallet': 'My Wallet',
  '/about': 'About Us',
  '/login': 'Log In',
  '/register': 'Sign Up',
  '/verify-email': 'Verify Email',
  '/forgot-password': 'Forgot Password',
  '/reset-password': 'Reset Password',
};

function getPageTitle(pathname, query) {
  if (pathname === '/') return 'Crypi – Live Crypto Prices & Alerts';
  if (pathname === '/coin/[symbol]') {
    // e.g. "BTC Price & Chart – Crypi". The symbol isn't known until the page has loaded.
    const base = typeof query.symbol === 'string' ? query.symbol.replace(/USDT$/i, '').toUpperCase() : '';
    return base ? `${base} Price & Chart – Crypi` : 'Coin Details – Crypi';
  }
  const page = PAGE_TITLES[pathname];
  return page ? `${page} – Crypi` : 'Crypi';
}

export default function App({ Component, pageProps }) {
  const { pathname, query } = useRouter();

  return (
    <AuthProvider>
      <ThemeProvider>
        <Head>
          <title>{getPageTitle(pathname, query)}</title>
        </Head>
        <div className="min-h-screen flex flex-col bg-white dark:bg-gray-900 transition-colors duration-200">
          <Header />
          <main className="flex-1">
            <Component {...pageProps} />
          </main>
          <footer className="relative z-10 text-center py-4 text-sm text-gray-400 dark:text-gray-600 border-t border-gray-100 dark:border-gray-800">
            © {new Date().getFullYear()} Crypi. All rights reserved.
          </footer>
        </div>
      </ThemeProvider>
    </AuthProvider>
  );
}
