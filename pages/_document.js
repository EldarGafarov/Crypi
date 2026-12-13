import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Tab icon (favicon). favicon.ico (16/32/48px) works everywhere; browsers that
            support SVG use the sharper favicon.svg. apple-touch-icon is the icon used when
            the site is added to an iPhone/iPad home screen. All three live in /public. */}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </Head>
      <body>
        {/*
          Runs BEFORE React loads — before anything is painted on screen.
          Reads the saved theme from localStorage and immediately adds the 'dark'
          class to <html> if needed.

          Without this, dark-mode users see a white flash on every page load because
          React starts in light mode and only switches after useEffect fires.
          The try/catch handles cases where localStorage is blocked (e.g. private browsing).
        */}
        <script dangerouslySetInnerHTML={{ __html: `
          (function() {
            try {
              var t = localStorage.getItem('theme');
              if (t === 'dark') document.documentElement.classList.add('dark');
            } catch(e) {}
          })();
        `}} />
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
