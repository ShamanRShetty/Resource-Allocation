import React, { useState, useEffect } from 'react';
import { useAuth } from '../utils/authContext';
import api, { beneficiaryAPI } from '../utils/api';
import { queueLossReport } from '../utils/indexedDB';
import { cached, remember } from '../utils/fieldCache';
import SyncButton from '../components/syncButton';

const types = [
  'home_damaged',
  'home_destroyed',
  'infrastructure',
  'missing_person',
  'death',
  'injury',
  'livelihood_lost',
  'property_damage',
  'crop_damage',
  'livestock_loss'
];
const services = {
  housing: 'Housing',
  livelihood: 'Cash for work',
  psychological: 'Counselling',
  medical: 'Medical care',
  financial: 'Financial aid',
  education: 'Education',
  legal: 'Legal aid'
};
const options = (values) =>
  values.map((value) => (
    <option key={value} value={value}>
      {value.replaceAll('_', ' ')}
    </option>
  ));

export default function Recovery() {
  const { user, isOnline } = useAuth();
  const [families, setFamilies] = useState(() => cached('families'));
  const [cases, setCases] = useState([]);
  const [caseError, setCaseError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gps, setGps] = useState(null);
  async function load() {
    try {
      const [list, reports] = await Promise.all([
        beneficiaryAPI.getAll({ limit: 500, status: 'active' }),
        api.get('/recovery')
      ]);
      setFamilies(list.data.beneficiaries);
      remember('families', list.data.beneficiaries);
      setCases(reports.data.cases);
      setCaseError('');
      setLoaded(true);
    } catch {
      setCaseError('Could not refresh cases. Showing available local information.');
    }
  }
  useEffect(() => {
    if (isOnline) load();
  }, [isOnline]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const data = {
      ...Object.fromEntries(fields),
      ...gps,
      recoveryNeeds: fields.getAll('service'),
      offlineId: crypto.randomUUID()
    };
    setBusy(true);
    try {
      let queued = !isOnline;
      if (isOnline) {
        try {
          await api.post('/recovery', data);
        } catch (error) {
          if (!error.offline) throw error;
          queued = true;
        }
      }
      if (queued) await queueLossReport(data);
      form.reset();
      setGps(null);
      setMessage(
        queued ? 'Saved on this device for sync.' : 'Report saved. Household priority updated.'
      );
      if (!queued) await load();
    } catch (error) {
      setMessage(error.response?.data.message || error.message);
    } finally {
      setBusy(false);
    }
  }

  async function assign(event, id) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api.patch('/recovery/' + id, data);
      setMessage('Recovery progress saved.');
      await load();
    } catch (error) {
      setMessage(error.response?.data.message || error.message);
    }
  }
  return (
    <div className="max-w-5xl mx-auto p-5 space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <h1 className="text-3xl font-bold">Losses & recovery</h1>
        <SyncButton onSyncComplete={load} />
      </div>
      <p role="status">{message}</p>
      {caseError && <div role="alert">{caseError} <button type="button" disabled={!isOnline} className="underline" onClick={load}>Retry</button></div>}
      <form onSubmit={submit} className="bg-white border rounded-xl p-5 grid gap-4 sm:grid-cols-2">
        <label>
          Household
          <select name="beneficiaryId" disabled={locating} onChange={() => setGps(null)} required className="input w-full">
            <option value="">Select a registered household</option>
            {families.map((f) => (
              <option key={f._id} value={f._id}>
                {f.name} · {f.address?.district} · {f._id.slice(-6)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Incident date
          <input name="incidentDate" type="date" required className="input w-full" />
        </label>
        <label>
          Loss
          <select name="type" className="input w-full">
            {options(types)}
          </select>
        </label>
        <label>
          Severity
          <select name="severity" className="input w-full">
            {options(['moderate', 'minor', 'severe', 'critical'])}
          </select>
        </label>
        <label className="sm:col-span-2">
          What happened?
          <textarea name="description" required className="input w-full" />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="font-semibold mb-2">Requested support</legend>
          {Object.entries(services).map(([id, name]) => (
            <label className="inline-block mr-5 mb-2" key={id}>
              <input type="checkbox" value={id} name="service" /> {name}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className="btn-secondary"
          disabled={!navigator.geolocation || locating || busy}
          onClick={() => {
            setLocating(true);
            setGps(null);
            navigator.geolocation.getCurrentPosition(
              ({ coords }) => {
                setGps({ latitude: coords.latitude, longitude: coords.longitude });
                setLocating(false);
              },
              () => {
                setMessage('Location unavailable. You can still submit.');
                setLocating(false);
              },
              { timeout: 10000 }
            );
          }}
        >
          {locating ? 'Locating…' : gps ? 'Location attached' : 'Attach current location'}
        </button>
        <button className="btn-primary" disabled={busy || locating}>
          {isOnline ? 'Report loss' : 'Save offline'}
        </button>
      </form>
      {user.role !== 'field_worker' && (
        <details className="bg-white border rounded-xl p-5">
          <summary className="cursor-pointer font-semibold">Add a government or NGO program</summary>
          <form
            className="flex flex-wrap gap-3 mt-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              try {
                await api.post('/recovery/programs', Object.fromEntries(new FormData(form)));
                form.reset();
                setMessage('Program added. Matching referrals refreshed.');
                await load();
              } catch (error) {
                setMessage(error.response?.data.message || error.message);
              }
            }}
          >
            <input className="input" name="name" placeholder="Provider and program" required />
            <select className="input" name="service" aria-label="Program service">
              {Object.entries(services).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <input className="input" name="district" placeholder="District (blank for all)" />
            <button className="btn-primary" disabled={!isOnline}>
              Add program
            </button>
          </form>
        </details>
      )}
      <h2 className="text-xl font-semibold">Recent cases</h2>
      {!isOnline && <p>Connect to refresh cases and update referrals.</p>}
      {isOnline && loaded && !caseError && !cases.length && <p>No reports yet.</p>}
      {cases.map((c) => (
        <article className="bg-white rounded-xl border p-5 space-y-2" key={c._id}>
          <h3 className="font-semibold">
            {c.beneficiary?.name} · {c.type.replaceAll('_', ' ')} · {c.severity}
          </h3>
          <p>
            {new Date(c.incidentDate).toLocaleDateString()} · {c.description}
          </p>
          <p>
            {c.recoveryNeeds.map((id) => services[id]).join(', ')} ·{' '}
            {c.recoveryStatus.replaceAll('_', ' ')} {c.program}
          </p>
          {c.matches?.length > 0 && <p>Matching services · {c.matches.map((p) => p.name).join(', ')}</p>}
          <datalist id={'programs-' + c._id}>
            {c.matches?.map((p) => (
              <option value={p.name} key={p._id} />
            ))}
          </datalist>
          {user.role !== 'field_worker' && (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => assign(e, c._id)}>
              <input
                required
                list={'programs-' + c._id}
                name="program"
                defaultValue={c.program}
                className="input"
                placeholder="Program or provider"
                aria-label="Program or provider"
              />
              <select
                name="recoveryStatus"
                aria-label="Progress"
                className="input"
                defaultValue={c.recoveryStatus}
              >
                {options(['not_started', 'in_progress', 'partially_recovered', 'fully_recovered'])}
              </select>
              <button disabled={!isOnline} className="btn-primary">
                Save progress
              </button>
            </form>
          )}
        </article>
      ))}
    </div>
  );
}
