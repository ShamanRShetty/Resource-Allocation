import React, { useEffect, useState } from 'react';
import api from '../utils/api';

const stages = ['PACKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];
export default function Dispatch({ households }) {
  const [active, setActive] = useState([]);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const results = await Promise.all(stages.map((stage) => api.get('/tracking/status/' + stage)));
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
      api.post('/tracking/create', {
        beneficiaryId,
        origin: { coordinates: [Number(longitude), Number(latitude)] }
      })
    );
  }

  return (
    <section className="my-6 bg-white rounded-xl shadow p-6 space-y-3">
      <h2 className="text-xl font-semibold">Delivery tracking</h2>
      <p>Start a shipment from the depot coordinates. Stock is deducted at verified handover.</p>
      <form onSubmit={create} className="flex flex-wrap gap-2">
        <select className="input" required name="beneficiaryId" aria-label="Delivery household">
          <option value="">Choose a geotagged household</option>
          {households.map((b) => (
            <option key={b._id} value={b._id}>
              {b.name} · {b._id.slice(-6)}
            </option>
          ))}
        </select>
        <input
          required
          className="input"
          type="number"
          min="-90"
          max="90"
          step="any"
          name="latitude"
          placeholder="Depot latitude"
        />
        <input
          required
          className="input"
          type="number"
          min="-180"
          max="180"
          step="any"
          name="longitude"
          placeholder="Depot longitude"
        />
        <button disabled={busy || stale} className="btn-primary">
          Create shipment
        </button>
      </form>
      <p role="alert">{error}</p>
      {stale && <button className="btn-secondary" onClick={() => refresh().catch(() => setError('Dispatch list still unavailable.'))}>
        Retry loading dispatch list
      </button>}
      {active.map((d) => {
        const next = stages[stages.indexOf(d.status) + 1];
        const update = (status) =>
          run(() => api.put('/tracking/' + d.trackingId + '/status', { status }));
        return (
          <div className="border-t pt-3 flex gap-3 flex-wrap items-center" key={d.trackingId}>
            <strong>{d.beneficiary?.name}</strong>
            <a className="text-blue-700 underline break-all" href={'/track/' + d.trackingId}>
              {d.trackingId}
            </a>
            <span>{d.status.replaceAll('_', ' ')}</span>
            {next ? (
              <button className="btn-secondary" disabled={busy || stale} onClick={() => update(next)}>
                Mark {next.toLowerCase().replaceAll('_', ' ')}
              </button>
            ) : (
              <span>Enter this tracking ID in Distribution at handover.</span>
            )}
            <button className="text-red-700" disabled={busy || stale} onClick={() => update('CANCELLED')}>
              Cancel shipment
            </button>
          </div>
        );
      })}
    </section>
  );
}
