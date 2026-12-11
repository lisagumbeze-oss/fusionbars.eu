import { ImageResponse } from 'next/og';

export const alt = 'Fusion Mushroom Bars EU — European Artisan Botanical Confections';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#FBFBF9',
          color: '#121212',
          padding: '64px 72px',
          borderTop: '14px solid #4A5D4E',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 18px',
              borderRadius: '9999px',
              backgroundColor: '#F0F4F1',
              border: '1px solid #4A5D4E',
              color: '#4A5D4E',
              fontSize: '22px',
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            EUROPEAN BOTANICAL CONFECTIONS
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              fontSize: '68px',
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: '-0.02em',
              color: '#121212',
            }}
          >
            Fusion Mushroom Bars EU
          </div>
          <div
            style={{
              fontSize: '30px',
              lineHeight: 1.35,
              color: '#5C5852',
              maxWidth: '960px',
            }}
          >
            Belgian Couverture Chocolate Bars · Fruit Pectin Gummies · European Dispatch
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: '28px',
            borderTop: '2px solid #E5E3DD',
            fontSize: '24px',
            color: '#4A5D4E',
            fontWeight: 600,
          }}
        >
          <span>fusionbars.eu</span>
          <span>Hubs: NL · ES · DE · FR</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
