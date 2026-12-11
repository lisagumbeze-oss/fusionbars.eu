import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fusion Mushroom Bars EU',
    short_name: 'Fusion EU',
    description:
      'European store for Belgian couverture mushroom chocolate bars, fruit pectin gummies, and curator boxes.',
    start_url: '/en',
    display: 'standalone',
    background_color: '#FBFBF9',
    theme_color: '#4A5D4E',
    icons: [
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
