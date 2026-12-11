import { permanentRedirect } from 'next/navigation';
import { DEFAULT_LOCALE } from '@/i18n';

export default function RootPage() {
  permanentRedirect(`/${DEFAULT_LOCALE}`);
}
