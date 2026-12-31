import Link from 'next/link';
import { ArrowRight, HelpCircle, Layers, Mail, ShoppingBag } from 'lucide-react';
import ContactIconSprite from '@/components/contact/ContactIconSprite';
import ContactChannelButtons from '@/components/contact/ContactChannelButtons';

export default function NotFound() {
  return (
    <main className="min-h-[70vh] bg-[#FBFBF9] text-[#121212] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-16">
      <ContactIconSprite />
      <div className="max-w-xl w-full rounded-2xl border border-[#E5E3DD] bg-white p-8 sm:p-10 text-center space-y-6 shadow-xs">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#F0F4F1] border border-[#4A5D4E]/20 px-3 py-1 text-xs font-semibold text-[#4A5D4E]">
          404 &middot; Page Not Found
        </p>

        <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#121212]">
          We couldn&apos;t find that page
        </h1>

        <p className="text-sm text-[#5C5852] leading-relaxed">
          The link may have moved or the URL may contain a typo. Browse the European chocolate &amp; gummy collection, open the wholesale sheet, or contact our support desk.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/en/shop"
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white text-xs font-semibold inline-flex items-center gap-2 transition"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Shop Collection</span>
          </Link>
          <Link
            href="/en/wholesale"
            className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] hover:bg-[#F0F4F1] text-[#121212] text-xs font-semibold inline-flex items-center gap-2 transition"
          >
            <Layers className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
            <span>Wholesale</span>
          </Link>
        </div>

        <nav aria-label="Helpful destinations" className="pt-4 border-t border-[#E5E3DD] flex flex-wrap items-center justify-center gap-4 text-xs text-[#5C5852]">
          <Link href="/en" className="hover:text-[#121212] inline-flex items-center gap-1 transition">
            <span>Home</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </Link>
          <Link href="/en/faq" className="hover:text-[#121212] inline-flex items-center gap-1 transition">
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>FAQ</span>
          </Link>
          <Link href="/en/contact" className="hover:text-[#121212] inline-flex items-center gap-1 transition">
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Contact Support</span>
          </Link>
        </nav>

        <div className="pt-2 flex justify-center">
          <ContactChannelButtons
            variant="product"
            location="not_found"
            context="general"
            locale="en"
            path="/404"
            pageType="not_found"
            caption="Need help finding a product?"
          />
        </div>
      </div>
    </main>
  );
}
