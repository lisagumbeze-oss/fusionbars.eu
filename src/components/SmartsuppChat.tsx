'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Script from 'next/script';

declare global {
  interface Window {
    smartsupp?: (...args: unknown[]) => void;
  }
}

/**
 * Smartsupp live chat. The bubble stays on the right.
 * The back-to-top control is placed on the opposite side.
 * Offset clears the mobile bottom navigation.
 */
const DEFAULT_SMARTSUPP_KEY = '0bdb3fb9e0920fff6f5fa54237b5821e00ff112f';

function isAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return /(?:^|\/)(admin|dashboard)(?:\/|$)/i.test(pathname);
}

function hideSmartsupp() {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-hide-smartsupp', 'true');
  }
  if (typeof window !== 'undefined' && typeof window.smartsupp === 'function') {
    try {
      window.smartsupp('chat:close');
      window.smartsupp('chat:hide');
    } catch {
      // ignore if widget API not ready yet
    }
  }
}

export default function SmartsuppChat() {
  const pathname = usePathname();
  const isAdmin = isAdminPath(pathname);
  const key = process.env.NEXT_PUBLIC_SMARTSUPP_KEY?.trim() || DEFAULT_SMARTSUPP_KEY;

  useEffect(() => {
    if (isAdmin) {
      hideSmartsupp();
      return;
    }

    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-hide-smartsupp');
    }

    const showChat = () => {
      if (typeof window !== 'undefined' && typeof window.smartsupp === 'function') {
        try {
          window.smartsupp('chat:show');
        } catch {
          // ignore if widget API not ready yet
        }
      }
    };

    showChat();
    const interval = window.setInterval(showChat, 500);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 3000);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [isAdmin, pathname]);

  // If SiteChrome/LocaleLayout unmounts (e.g. client-side nav from /[locale] to /admin),
  // ensure any previously loaded Smartsupp widget is closed and hidden.
  useEffect(() => {
    return () => {
      hideSmartsupp();
    };
  }, []);

  if (isAdmin) {
    return null;
  }

  const bootstrap = `
    var _smartsupp = window._smartsupp || {};
    _smartsupp.key = ${JSON.stringify(key)};
    _smartsupp.orientation = "right";
    _smartsupp.offsetX = 16;
    _smartsupp.offsetY = window.matchMedia("(max-width: 1023px)").matches ? 88 : 24;
    window._smartsupp = _smartsupp;
    window.smartsupp || (function (d) {
      var s, c, o = smartsupp = function () { o._.push(arguments); };
      o._ = [];
      s = d.getElementsByTagName("script")[0];
      c = d.createElement("script");
      c.type = "text/javascript";
      c.charset = "utf-8";
      c.async = true;
      c.src = "https://www.smartsuppchat.com/loader.js?";
      s.parentNode.insertBefore(c, s);
    })(document);

    (function () {
      var style = document.createElement("style");
      style.id = "smartsupp-mobile-offset";
      style.textContent = "";
      document.head.appendChild(style);

      function liftChat() {
        var mobile = window.matchMedia("(max-width: 1023px)").matches;
        var nav = document.querySelector("nav[aria-label='Mobile primary navigation']");
        var lift = mobile && nav;
        style.textContent = lift
          ? "#widgetButtonFrame { bottom: calc(var(--mobile-bottom-nav-height, 4rem) + env(safe-area-inset-bottom, 0px) + 12px) !important; }"
          : "";
        var frame = document.getElementById("widgetButtonFrame");
        if (!frame) return;
        if (lift) frame.style.setProperty("bottom", "calc(var(--mobile-bottom-nav-height, 4rem) + env(safe-area-inset-bottom, 0px) + 12px)", "important");
        else frame.style.removeProperty("bottom");
      }

      var attempts = 0;
      var timer = window.setInterval(function () {
        liftChat();
        attempts += 1;
        if (attempts > 20) window.clearInterval(timer);
      }, 500);
      window.addEventListener("resize", liftChat);
    })();
  `;

  return (
    <>
      <Script id="smartsupp-chat" strategy="afterInteractive">
        {bootstrap}
      </Script>
      <noscript>
        Powered by{' '}
        <a href="https://www.smartsupp.com" target="_blank" rel="noopener noreferrer">
          Smartsupp
        </a>
      </noscript>
    </>
  );
}
