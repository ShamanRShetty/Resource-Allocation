import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Kit';
export default function Card({ row, replace }) {
  const { t } = useTranslation();
  const [url, set] = useState(null);
  useEffect(() => {
    let current = true;
    async function render() {
      const QR = await import('qrcode');
      const canvas = document.createElement('canvas');
      canvas.width = 840;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0f2744';
      ctx.fillRect(0, 0, 840, 480);
      ctx.fillStyle = '#75e3cb';
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('ResilienceHub', 40, 80);
      ctx.fillStyle = 'white';
      ctx.font = '28px sans-serif';
      ctx.fillText(t('Household relief card'), 40, 168, 390);
      ctx.font = 'bold 34px monospace';
      ctx.fillText(row.householdId, 40, 255, 390);
      ctx.font = '21px sans-serif';
      ctx.fillText(t('Present at the relief desk'), 40, 414, 385);
      const qr = await QR.toCanvas(row.cardToken, { width: 360, margin: 4, errorCorrectionLevel: 'M' });
      ctx.drawImage(qr, 445, 60);
      if (current) set(canvas.toDataURL());
    }
    if (row.cardToken) render().catch(() => set(false));
    return () => {
      current = false;
    };
  }, [row, t]);
  return (
    <div className="hh-stack">
      <h2>{t('Relief card')}</h2>
      {url && (
        <>
          <img className="print-card" src={url} alt={t('Household relief card') + ' ' + row.householdId} />
          <div className="flex flex-wrap gap-2">
            <a className="action primary" href={url} download="relief-card.png">
              {t('Download card')}
            </a>
            <Button variant="secondary" onClick={() => window.print()}>
              {t('Print card')}
            </Button>
          </div>
        </>
      )}
      {url === false && <p role="alert">{t('Card rendering failed')}</p>}
      {replace && (
        <Button variant="secondary" onClick={replace}>
          {row.cardToken ? t('Replace lost card') : t('Issue card')}
        </Button>
      )}
    </div>
  );
}
