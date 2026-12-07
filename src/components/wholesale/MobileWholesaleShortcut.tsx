'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Layers } from 'lucide-react';
import { useCommerce } from '@/context/CommerceContext';
import { trackWholesaleEvent } from '@/lib/analytics';

export default function MobileWholesaleShortcut() {
  const { locale, wholesaleConfig } = useCommerce();
  const pathname = usePathname() || '';

  if (!wholesaleConfig.enabled) return null;

  // Avoid collisions on admin, checkout, cart, wholesale itself, and product detail (which has a sticky ATC bar)
  const hidden =
    pathname.includes('/wholesale') ||
    pathname.includes('/admin') ||
    pathname.includes('/checkout') ||
    pathname.includes('/cart') ||
    pathname.includes('/products/');

  if (hidden) return null;

  const maxDiscount = wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0);
  if (maxDiscount <= 0) return null;

  return (
    <Link
      href={`/${locale}/wholesale`}
      onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'mobile_floating_pill', locale })}
      aria-label={`Wholesale bulk pricing, save up to ${maxDiscount}%`}
      className="lg:hidden fixed left-1/2 -translate-x-1/2 z-30 bottom-[calc(var(--mobile-bottom-nav-height)+0.75rem+env(safe-area-inset-bottom,0px))] inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#121212] text-[#FBFBF9] border border-[#4A5D4E] text-[11px] font-semibold shadow-lg whitespace-nowrap"
    >
      <Layers className="w-3.5 h-3.5 text-[#88A48D]" aria-hidden="true" />
      <span>Wholesale &middot; Save up to {maxDiscount}%</span>
    </Link>
  );
}
