'use client';

import { useEffect } from 'react';
import { trackWholesaleEvent } from '@/lib/analytics';

export default function WholesaleAnalyticsTracker({ locale }: { locale: string }) {
  useEffect(() => {
    trackWholesaleEvent('wholesale_page_view', { locale });
  }, [locale]);

  return null;
}
