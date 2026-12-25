import { useEffect, useState } from 'react';
import { trackingAPI } from '@/services/api';

const stages = ['PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];

export function useDispatch() {
  const [active, setActive] = useState([]);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const results = await Promise.all(stages.map((stage) => trackingAPI.byStatus(stage)));
    setStale(false);
    setError('');
    setActive(results.flatMap((r) => r.data.deliveries));
  }

  useEffect(() => {
    refresh().catch(() => setStale(true));
  }, []);

  async function run(request) {
    setBusy(true);
    setError('');
    try {
      await request();
      await refresh().catch(() => {
        setStale(true);
        setError('Change saved. Refresh before making another change.');
      });
    } catch (e) {
      setError(e.response?.data.message || e.message);
    } finally {
      setBusy(false);
    }
  }

  function create(event) {
    event.preventDefault();
    const { beneficiaryId, latitude, longitude } = Object.fromEntries(new FormData(event.currentTarget));
    run(() =>
      trackingAPI.create({
        beneficiaryId,
        origin: { coordinates: [Number(longitude), Number(latitude)] }
      })
    );
  }

  const updateStatus = (id, status) => run(() => trackingAPI.update(id, status));

  return { stages, active, error, setError, stale, busy, refresh, create, updateStatus };
}
