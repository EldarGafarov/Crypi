/**
 * Header Component
 * Site-wide navigation bar, the same on every page:
 *   left   — Crypi logo (links home) + nav links (Dashboard, About, Wallet when logged in)
 *   right  — guests: "Log in" + "Sign up"; logged in: "Logout"; theme toggle
 *   mobile — links and account buttons fold into a ☰ menu below the bar
 */

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { IoMoonSharp, IoSunnySharp, IoMenuSharp, IoCloseSharp, IoTrendingUpSharp } from 'react-icons/io5';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

// `match` decides when a link is highlighted as the current page.
// Coin detail pages count as Dashboard, since that's where you open them from.
const NAV_LINKS = [
  { href: '/dashboard', label: 'Dashboard', match: (p) => p === '/dashboard' || p.startsWith('/coin/') },
  { href: '/about', label: 'About', match: (p) => p === '/about' },
  { href: '/wallet', label: 'Wallet', match: (p) => p === '/wallet', authOnly: true },
];

const navLinkClass = (active) =>
  `px-3 py-2 rounded-lg text-sm font-medium transition ${
    active ? 'bg-white/20 text-white' : 'text-white hover:bg-white/10'
  }`;

// Same look as a nav link, so it's highlighted too while you're on /login
const loginClass = (active) => navLinkClass(active);

// White on the light (cyan) header, cyan on the dark header
const signUpClass =
  'px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition ' +
  'bg-white text-blue-600 hover:bg-gray-100 dark:bg-cyan-600 dark:text-white dark:hover:bg-cyan-700';

const logoutClass = 'px-3 py-2 rounded-lg text-sm font-medium border border-white/40 text-white hover:bg-white/10 transition';

export default function Header() {
  const { toggleDarkMode } = useTheme();
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu whenever the user navigates somewhere
  useEffect(() => {
    const close = () => setMenuOpen(false);
    router.events.on('routeChangeStart', close);
    return () => router.events.off('routeChangeStart', close);
  }, [router.events]);

  const closeMenu = () => setMenuOpen(false);
  const links = NAV_LINKS.filter((link) => !link.authOnly || user);

  const handleLogout = async () => {
    closeMenu();
    await logout();
  };

  // Light: cyan→blue gradient (cyan-600, deep enough for white text).
  // Dark: flat near-black bar with a thin border, one step darker than the gray-900 pages.
  return (
    <header className="sticky top-0 z-40 shadow-md
      bg-gradient-to-r from-cyan-600 to-blue-600
      dark:bg-none dark:bg-gray-950 dark:border-b dark:border-gray-800">
      <nav className="max-w-7xl mx-auto px-4 h-16 flex items-center gap-6">

        {/* Logo */}
        <Link href="/" onClick={closeMenu} className="flex items-center gap-2 text-white text-xl font-extrabold tracking-tight">
          <span className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
            <IoTrendingUpSharp size={20} />
          </span>
          Crypi
        </Link>

        {/* Nav links (desktop) */}
        <div className="hidden md:flex items-center gap-1">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={navLinkClass(link.match(router.pathname))}>
              {link.label}
            </Link>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* Account buttons (desktop) — hidden until the auth check finishes, to avoid flicker */}
          {!loading && (
            <div className="hidden md:flex items-center gap-2">
              {user ? (
                <button onClick={handleLogout} className={logoutClass}>Logout</button>
              ) : (
                <>
                  <Link href="/login" className={loginClass(router.pathname === '/login')}>Log in</Link>
                  <Link href="/register" className={signUpClass}>Sign up</Link>
                </>
              )}
            </div>
          )}

          {/* Theme toggle — shows the mode you'd switch to. The icon is swapped with
              Tailwind dark: classes (no isDarkMode), so it's right from the first paint. */}
          <button
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            title="Toggle dark mode"
            className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/15 transition"
          >
            <IoMoonSharp className="w-5 h-5 dark:hidden" />
            <IoSunnySharp className="w-5 h-5 hidden dark:block text-yellow-300" />
          </button>

          {/* Menu button (mobile) */}
          <button
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center text-white hover:bg-white/15 transition"
          >
            {menuOpen ? <IoCloseSharp className="w-6 h-6" /> : <IoMenuSharp className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-t border-white/15 px-4 pt-2 pb-4">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className={`${navLinkClass(link.match(router.pathname))} text-base`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {!loading && (
            <div className="flex gap-2 mt-3 pt-3 border-t border-white/15">
              {user ? (
                <button onClick={handleLogout} className={`${logoutClass} flex-1`}>Logout</button>
              ) : (
                <>
                  <Link href="/login" onClick={closeMenu} className={`${loginClass(router.pathname === '/login')} flex-1 text-center border border-white/40`}>
                    Log in
                  </Link>
                  <Link href="/register" onClick={closeMenu} className={`${signUpClass} flex-1 text-center`}>
                    Sign up
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
