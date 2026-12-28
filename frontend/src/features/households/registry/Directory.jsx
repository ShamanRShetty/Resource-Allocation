import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui/Kit';
import api from '@/services/api';
function Scanner({ found }) {
  const { t } = useTranslation();
  const video = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false,
      stream,
      timer;
    async function start() {
      const { default: decode } = await import('jsqr');
      if (stopped) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const el = video.current;
      el.srcObject = stream;
      await el.play();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      function tick() {
        if (stopped) return;
        if (el.videoWidth) {
          canvas.width = Math.min(el.videoWidth, 800);
          canvas.height = (canvas.width * el.videoHeight) / el.videoWidth;
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
          const code = decode(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height
          );
          if (code?.data) {
            found(code.data);
            return;
          }
        }
        timer = setTimeout(tick, 250);
      }
      tick();
    }
    start().catch(() => setFailed(true));
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [found]);
  return failed ? (
    <p role="alert">{t('Camera unavailable. Enter a code or upload a photo.')}</p>
  ) : (
    <video aria-label={t('Scan QR card')} className="w-full rounded-lg" muted playsInline ref={video} />
  );
}
export default function Directory({ response, camps, scan, close, show }) {
  const { t } = useTranslation();
  const [q, type] = useState(''),
    [params, set] = useState({ page: 1 }),
    [camera, start] = useState(scan),
    [error, fail] = useState(false);
  const result = useQuery({
    queryKey: ['registry', response, params],
    queryFn: async ({ signal }) =>
      (await api.get('/dashboard/households', { params: { response, ...params }, signal })).data
  });
  const [code, found] = useState('');
  useEffect(() => {
    if (!code) return;
    start(false);
    type(code);
    set({ page: 1, token: code });
    found('');
  }, [code]);
  async function photo(file) {
    if (!file) return;
    fail(false);
    try {
      const { default: decode } = await import('jsqr');
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d');
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const code = decode(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        canvas.width,
        canvas.height
      );
      if (!code?.data) throw Error();
      found(code.data);
    } catch {
      fail(true);
    }
  }
  return (
    <Modal title={t('Find household')} close={close}>
      <form
        className="hh-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const val = q.trim();
          set({
            page: 1,
            ...(/^[a-f0-9-]{36}$/i.test(val) ? { token: val } : { q: val }),
            camp: params.camp,
            verified: params.verified
          });
        }}
      >
        {camera && <Scanner found={found} />}
        <Button variant="secondary" onClick={() => start(!camera)}>
          {camera ? t('Stop camera') : t('Scan QR card')}
        </Button>
        <label>
          {t('Upload QR image')}
          <input type="file" accept="image/*" onChange={(e) => photo(e.target.files[0])} />
        </label>
        {error && <p role="alert">{t('No QR detected')}</p>}
        <label>
          {t('Name, phone or reference')}
          <input value={q} onChange={(e) => type(e.target.value)} />
        </label>
        <div className="hh-pair">
          <select
            aria-label={t('Relief camp')}
            value={params.camp || ''}
            onChange={(e) => set({ ...params, page: 1, camp: e.target.value || undefined })}
          >
            <option value="">{t('All camps')}</option>
            {camps.map((c) => (
              <option value={c._id} key={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t('Verification')}
            value={params.verified || ''}
            onChange={(e) => set({ ...params, page: 1, verified: e.target.value || undefined })}
          >
            <option value="">{t('All statuses')}</option>
            <option value="yes">{t('Verified')}</option>
            <option value="no">{t('Pending')}</option>
          </select>
        </div>
        <Button type="submit">{t('Search')}</Button>
        {result.isError ? (
          <p role="alert">{t('Search failed. Check the code or connection.')}</p>
        ) : !result.data ? (
          <p>{t('Loading')}</p>
        ) : (
          <>
            {!result.data.rows.length && <p>{t('No matching households')}</p>}
            {result.data.rows.map((h) => (
              <button type="button" key={h._id} className="hh-row" onClick={() => show(h._id)}>
                <strong>{h.name}</strong> · {h.householdId}
                <br />
                {h.verified ? t('Verified') : t('Pending')} · {h.familySize}{' '}
                {h.familySize === 1 ? t('person') : t('people')}
              </button>
            ))}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={params.page === 1}
                onClick={() => set({ ...params, page: params.page - 1 })}
              >
                {t('Previous')}
              </Button>
              <Button
                variant="secondary"
                disabled={!result.data.more}
                onClick={() => set({ ...params, page: params.page + 1 })}
              >
                {t('Next')}
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
