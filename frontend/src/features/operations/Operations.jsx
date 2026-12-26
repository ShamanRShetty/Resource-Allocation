import { roles } from '../authentication/roles';
import { useState } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { useOperations } from './useOperations';

const coordinates = { longitude: 'number', latitude: 'number' };
const fields = {
  disasters: {
    name: 'text',
    type: 'text',
    severity: ['low', 'moderate', 'high', 'critical'],
    startDate: 'date',
    phase: ['Preparedness', 'Response', 'Stabilization', 'Recovery', 'Closed'],
    ...coordinates
  },
  organizations: {
    name: 'text',
    type: 'text',
    contact: 'text',
    verificationStatus: ['pending', 'verified', 'suspended'],
    ...coordinates
  },
  memberships: {
    organization: 'ref',
    disaster: 'ref',
    user: 'ref',
    role: [...roles, 'manager', 'worker', 'observer'],
    access: ['read', 'write']
  },
  camps: {
    name: 'text',
    capacity: 'number',
    occupancy: 'number',
    facilities: 'text',
    contact: 'text',
    status: ['open', 'full', 'closed'],
    ...coordinates
  },
  warehouses: { name: 'text', manager: 'ref', status: ['open', 'closed'], ...coordinates }
};
const label = (key) =>
  key === 'manager'
    ? 'Manager'
    : key === 'facilities'
      ? 'Facilities (comma separated)'
      : key.replace(/[A-Z]/g, (m) => ' ' + m.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
const style = 'rounded-lg border bg-white p-2 text-slate-900';
function Editor({ kind, row, options, onSave, busy }) {
  const point = kind === 'disasters' ? 'area' : 'location';
  const initial = {
    ...row,
    longitude: row[point]?.coordinates[0],
    latitude: row[point]?.coordinates[1],
    startDate: row.startDate?.slice(0, 10)
  };
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const key in data) if (fields[kind][key] === 'number') data[key] = Number(data[key]);
    if ('longitude' in data) {
      data[point] = { type: 'Point', coordinates: [data.longitude, data.latitude] };
      delete data.longitude;
      delete data.latitude;
    }
    if (kind === 'camps')
      data.facilities = data.facilities
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    onSave({ id: row._id, data });
  }
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {Object.entries(fields[kind]).map(([key, type]) => {
        if (row._id && kind === 'memberships' && type === 'ref') return null;
        const choices =
          type === 'ref'
            ? options[key] || []
            : Array.isArray(type)
              ? type.map((name) => ({ _id: name, name }))
              : null;
        return (
          <label key={key} className="grid gap-1">
            {label(key)}
            {choices ? (
              <select className={style} name={key} required defaultValue={initial[key] || ''}>
                <option value="">Choose…</option>
                {choices.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={style}
                type={type}
                name={key}
                step={key in coordinates ? 'any' : undefined}
                defaultValue={initial[key]}
                required={key !== 'facilities'}
              />
            )}
          </label>
        );
      })}
      <button disabled={busy} className="rounded-lg bg-teal-800 text-white p-2">
        {row._id ? 'Save changes' : 'Create record'}
      </button>
    </form>
  );
}
function Workspace({ admin }) {
  const [selected, select] = useState('');
  const [kind, setKind] = useState(admin ? 'disasters' : 'camps');
  const [row, edit] = useState(null);
  const { contexts, context, records, save, options, error, queued, retry } = useOperations(
    admin,
    selected,
    kind
  );
  const scoped = ['camps', 'warehouses'].includes(kind);
  const write = !scoped
    ? admin
    : context?.permissions.write.includes(kind) && context.disaster.phase !== 'Closed';
  function switchView(next) {
    setKind(next);
    edit(null);
    save.reset();
  }
  function describe(item) {
    return (
      item.name ||
      ['disaster', 'organization', 'user']
        .map((key) => options[key]?.find((o) => o._id === item[key])?.name || item[key])
        .join(' / ')
    );
  }
  const message = error || save.error;
  return (
    <section className="mx-auto max-w-4xl space-y-5 p-5">
      <h1 className="text-3xl font-bold">Relief operations</h1>
      <p>
        Choose a disaster and organization to manage camps and warehouses here. Other pages still use legacy
        records.
      </p>
      <label className="grid gap-2">
        Disaster and organization
        <select
          className={style}
          disabled={save.isPending}
          value={selected}
          onChange={(e) => {
            select(e.target.value);
            switchView('camps');
          }}
        >
          <option value="">Select a response</option>
          {contexts.data?.map((c) => (
            <option key={c._id} value={c._id}>
              {c.disaster.name} · {c.organization.name} · {c.disaster.phase}
            </option>
          ))}
        </select>
      </label>
      {contexts.data?.length === 0 && (
        <p>
          No active memberships.{' '}
          {admin
            ? 'Create a disaster, verify an organization and add a membership.'
            : 'Ask an administrator for access.'}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {Object.keys(fields)
          .filter((k) =>
            ['camps', 'warehouses'].includes(k) ? context?.permissions.read.includes(k) : admin
          )
          .map((k) => (
            <button
              className={style}
              key={k}
              disabled={save.isPending}
              aria-pressed={kind === k}
              onClick={() => switchView(k)}
            >
              {label(k)}
            </button>
          ))}
      </div>
      {context && (
        <p>
          {context.role.replaceAll('_', ' ')} · {context.access} · {context.disaster.name} /{' '}
          {context.organization.name}
        </p>
      )}
      {queued.data > 0 && (
        <button disabled={retry.isPending} onClick={() => retry.mutate()} className="btn-primary">
          Sync {queued.data} pending records for this response
        </button>
      )}
      {retry.isError && (
        <p role="alert">Replay stopped. Records retained. Check permissions and reconnect.</p>
      )}
      {message && (
        <p role="alert">
          {message.response?.data?.message || 'Unable to reach operations. Check your connection.'}
        </p>
      )}
      {contexts.isLoading || records.isLoading ? (
        <p role="status">Loading operations…</p>
      ) : scoped && !context ? (
        <p>Select a response first.</p>
      ) : (
        !error && (
          <>
            <h2 className="text-xl font-bold">{label(kind)}</h2>
            {write && (
              <button
                className={style}
                disabled={save.isPending}
                onClick={() => {
                  save.reset();
                  edit(row ? null : {});
                }}
              >
                {row ? 'Cancel' : 'Add record'}
              </button>
            )}
            {row && write && (
              <Editor
                key={kind + (row._id || 'new')}
                {...{ kind, row, options }}
                busy={save.isPending}
                onSave={(input) => save.mutate(input, { onSuccess: () => edit(null) })}
              />
            )}
            {!records.data?.length && <p>No records yet.</p>}
            {records.data?.map((item) => (
              <article
                key={item._id}
                className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4"
              >
                <div className="mr-auto">
                  <strong>{describe(item)}</strong>
                  <p>
                    {item.phase || item.verificationStatus || item.status || item.role + ' · ' + item.access}{' '}
                    {kind === 'camps' && item.occupancy + ' / ' + item.capacity}
                  </p>
                  {item.user && <small>User ID {item.user}</small>}
                </div>
                {write && !row && (
                  <>
                    <button className={style} disabled={save.isPending} onClick={() => edit(item)}>
                      Edit
                    </button>
                    <button
                      className={style}
                      disabled={save.isPending}
                      onClick={() => {
                        if (window.confirm('Archive ' + describe(item) + '?')) save.mutate({ id: item._id });
                      }}
                    >
                      Archive
                    </button>
                  </>
                )}
              </article>
            ))}
          </>
        )
      )}
    </section>
  );
}
export default function Operations() {
  const { user } = useAuth();
  return <Workspace key={user.id} admin={user.role === 'admin'} />;
}
