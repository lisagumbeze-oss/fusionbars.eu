'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import MobileBottomNav from '@/components/MobileBottomNav';
import CartDrawer from '@/components/CartDrawer';
import CookieConsentBanner from '@/components/CookieConsentBanner';
import SmartsuppChat from '@/components/SmartsuppChat';
import ContactIconSprite from '@/components/contact/ContactIconSprite';
import FloatingContactDock from '@/components/contact/FloatingContactDock';
import MobileWholesaleShortcut from '@/components/wholesale/MobileWholesaleShortcut';

export default function SiteChrome({
  children,
  pageLinkIndex,
}: {
  children: React.ReactNode;
  pageLinkIndex?: React.ReactNode;
}) {
  const pathname = usePathname() || '';
  if (/(?:^|\/)(admin|dashboard)(?:\/|$)/i.test(pathname)) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] text-[#121212]">
        <SmartsuppChat />
        {children}
      </div>
    );
  }
  return (
    <div className="relative flex min-h-screen flex-col bg-[#FBFBF9] text-[#121212]">
      <ContactIconSprite />
      <Header />
      <main className="flex-1 outline-none">
        {children}
        {pageLinkIndex}
      </main>
      <Footer />
      <MobileBottomNav />
      <CartDrawer />
      <CookieConsentBanner />
      <SmartsuppChat />
      <MobileWholesaleShortcut />
      <FloatingContactDock />
    </div>
  );
}
