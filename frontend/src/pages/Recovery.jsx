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
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Losses and recovery
          </h1>
          <p className="text-[var(--ink-muted)] mt-1">
            Report household losses and coordinate recovery programs
          </p>
        </div>
        <SyncButton onSyncComplete={load} />
      </div>

      {message && (
        <p role="status" className="text-sm text-[var(--ink-subtle)] bg-[var(--mint-tint)] border border-[var(--line-strong)] rounded-lg px-4 py-3">
          {message}
        </p>
      )}
      {caseError && (
        <div role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-center justify-between gap-4">
          <span>{caseError}</span>
          <button type="button" disabled={!isOnline} className="underline font-medium shrink-0" onClick={load}>
            Retry
          </button>
        </div>
      )}

      <form onSubmit={submit} className="bg-white border border-[var(--line)] rounded-2xl p-6 grid gap-4 sm:grid-cols-2 shadow-sm">
        <label className="grid gap-1.5 text-sm font-medium text-[var(--ink-subtle)]">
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
        <label className="grid gap-1.5 text-sm font-medium text-[var(--ink-subtle)]">
          Incident date
          <input name="incidentDate" type="date" required className="input w-full tabular-nums" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-[var(--ink-subtle)]">
          Loss type
          <select name="type" className="input w-full">
            {options(types)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-[var(--ink-subtle)]">
          Severity
          <select name="severity" className="input w-full">
            {options(['moderate', 'minor', 'severe', 'critical'])}
          </select>
        </label>
        <label className="sm:col-span-2 grid gap-1.5 text-sm font-medium text-[var(--ink-subtle)]">
          What happened
          <textarea name="description" required className="input w-full min-h-[88px]" placeholder="Brief summary of the loss" />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-[var(--ink)] mb-2">Requested support</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.entries(services).map(([id, name]) => (
              <label className="inline-flex items-center gap-2 text-sm text-[var(--ink-subtle)] min-h-[36px] cursor-pointer" key={id}>
                <input type="checkbox" value={id} name="service" className="rounded border-[var(--border-control)]" />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          className="btn-secondary min-h-[44px]"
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
          {locating ? 'Locating' : gps ? 'Location attached' : 'Attach current location'}
        </button>
        <button className="btn-primary min-h-[44px]" disabled={busy || locating}>
          {isOnline ? 'Report loss' : 'Save offline'}
        </button>
      </form>

      {user.role !== 'field_worker' && (
        <details className="bg-white border border-[var(--line)] rounded-2xl p-6 shadow-sm">
          <summary className="cursor-pointer text-sm font-medium text-[var(--ink)]">
            Add a government or NGO program
          </summary>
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
            <input className="input flex-1 min-w-[200px]" name="name" placeholder="Provider and program" required />
            <select className="input" name="service" aria-label="Program service">
              {Object.entries(services).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <input className="input" name="district" placeholder="District (blank for all)" />
            <button className="btn-primary min-h-[44px]" disabled={!isOnline}>
              Add program
            </button>
          </form>
        </details>
      )}

      <div className="space-y-4 pt-2">
        <h2 className="text-lg font-medium text-[var(--ink)]">Recent cases</h2>
        {!isOnline && <p className="text-sm text-[var(--ink-muted)]">Connect to refresh cases and update referrals</p>}
        {isOnline && loaded && !caseError && !cases.length && (
          <p className="text-sm text-[var(--ink-muted)]">No reports yet</p>
        )}
        {cases.map((c) => (
          <article className="bg-white rounded-2xl border border-[var(--line)] p-6 space-y-3 shadow-sm" key={c._id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-medium text-[var(--ink)]">
                {c.beneficiary?.name} · {c.type.replaceAll('_', ' ')}
              </h3>
              <span className="text-xs font-medium text-[var(--ink-muted)] capitalize">
                {c.severity} · {new Date(c.incidentDate).toLocaleDateString()}
              </span>
            </div>
            <p className="text-sm text-[var(--ink-subtle)]">{c.description}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {c.recoveryNeeds.map((id) => services[id]).join(', ')} ·{' '}
              {c.recoveryStatus.replaceAll('_', ' ')} {c.program ? `· ${c.program}` : ''}
            </p>
            {c.matches?.length > 0 && (
              <p className="text-xs text-[var(--sea)]">
                Matching services · {c.matches.map((p) => p.name).join(', ')}
              </p>
            )}
            <datalist id={'programs-' + c._id}>
              {c.matches?.map((p) => (
                <option value={p.name} key={p._id} />
              ))}
            </datalist>
            {user.role !== 'field_worker' && (
              <form className="flex flex-wrap gap-3 pt-2 border-t border-[var(--line)]" onSubmit={(e) => assign(e, c._id)}>
                <input
                  required
                  list={'programs-' + c._id}
                  name="program"
                  defaultValue={c.program}
                  className="input flex-1 min-w-[200px]"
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
                <button disabled={!isOnline} className="btn-primary min-h-[44px]">
                  Save progress
                </button>
              </form>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
