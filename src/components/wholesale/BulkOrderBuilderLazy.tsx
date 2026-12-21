'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { NormalizedProduct } from '@/types';

const BulkOrderBuilder = dynamic(() => import('./BulkOrderBuilder'), {
  loading: () => (
    <div className="rounded-2xl border border-[#E5E3DD] bg-white p-8 text-center text-xs text-[#5C5852]">
      Loading interactive bulk order sheet...
    </div>
  ),
  ssr: false,
});

export default function BulkOrderBuilderLazy({
  products,
  categories,
}: {
  products: NormalizedProduct[];
  categories: Array<{ name: string; slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#E5E3DD] bg-white p-8 text-center text-xs text-[#5C5852]">
          Loading interactive bulk order sheet...
        </div>
      }
    >
      <BulkOrderBuilder products={products} categories={categories} />
    </Suspense>
  );
}
