import Profile from '../households/registry/Profile';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { useAuth } from '@/app/providers/authContext';
import { useRecords } from '@/features/operations/useOperations';
import { LoadingState, ErrorState } from '@/components/ui/States';
import { Button } from '@/components/ui/Kit';
import { toast } from '@/components/ui/feed_back';
import api from '@/services/api';
import LegacyDashboard from './LegacyDashboard';
import Actions from './ResponseActions';
import './dashboard.css';

const titles = {
  disaster_admin: 'Disaster administration',
  ngo_coordinator: 'NGO coordination',
  field_worker: 'Field work',
  warehouse_manager: 'Warehouse',
  volunteer: 'Volunteer',
  donor: 'My contributions',
  auditor: 'Response audit'
};
function Failure({ query }) {
  return (
    <ErrorState>
      Failed to load dashboard. {query.error?.response?.data?.message}
      <Button variant="secondary" onClick={() => query.refetch()}>
        Retry
      </Button>
    </ErrorState>
  );
}
export default function Dashboard() {
  const { user } = useAuth();
  const donor = user.role === 'donor';
  const contexts = useRecords('contexts', {}, !donor);
  const [params, set] = useSearchParams();
  const id = params.get('response');
  const rows = contexts.data;
  const context = rows?.find((row) => row._id === id);
  useEffect(() => {
    if (!donor && !id && rows?.length) set({ response: rows[0]._id }, { replace: true });
  }, [donor, id, rows, set]);
  if (donor) return <Board user={user} />;
  if (contexts.isError) return <Failure query={contexts} />;
  if (contexts.isPending) return <LoadingState>Loading assignments</LoadingState>;
  if (!context) {
    if (!id && !rows?.length && !user.scopedOnly && ['admin', 'field_worker', 'ngo'].includes(user.role))
      return <LegacyDashboard />;
    return (
      <section className="card">
        <h1>Response dashboard</h1>
        <p>
          {rows?.length
            ? 'Select an assigned operation above.'
            : 'No assigned operations. Ask your administrator for membership.'}
        </p>
        <Link className="action secondary" to="/operations">
          Operations
        </Link>
      </section>
    );
  }
  if (params.has('household'))
    return (
      <Profile
        key={params.get('household')}
        id={params.get('household')}
        context={context}
        back={() => set({ response: id })}
      />
    );
  return <Board key={id} context={context} user={user} />;
}
const transitions = {
  task: ['complete', 'Complete task'],
  incoming: ['receive', 'Mark received'],
  outgoing: ['receive', 'Confirm delivery'],
  request: ['approve', 'Approve request'],
  duplicate: ['review', 'Mark reviewed'],
  damage: ['resolve', 'Resolve'],
  emergency: ['resolve', 'Resolve'],
  discrepancy: ['resolve', 'Resolve']
};
function useReport(params, enabled = true) {
  return useQuery({
    queryKey: ['reports', params],
    enabled,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => (await api.get('/dashboard', { params, signal })).data
  });
}
function Board({ context, user }) {
  const client = useQueryClient();
  const [filters, filter] = useState({});
  const [selection, select] = useState({});
  const { detail, page = 1, search } = selection;
  const response = context?._id;
  const params = { response, ...filters };
  const summary = useReport(params);
  const data = summary.data;
  const role = data?.role;
  const open = (detail, search) => {
    select({ detail, search, page: 1 });
    requestAnimationFrame(() => document.getElementById('report-detail')?.focus());
  };
  const records = useReport({ ...params, detail, page, search }, !!detail);
  const act = useMutation({
    mutationFn: (body) => api.post('/dashboard', body, { params: { response } }),
    onSuccess: () => {
      toast('Action recorded');
      client.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (e) => toast(e.response?.data?.message || 'Unable to save')
  });
  useEffect(() => {
    if (role === 'volunteer') select({ detail: 'Assigned tasks' });
    if (role === 'donor') select({ detail: 'Donation history' });
  }, [role]);
  function change(key, value) {
    filter({ ...filters, [key]: value || undefined });
    select({ ...selection, page: 1 });
  }
  const value = (label) => data.metrics.find((item) => item.label === label)?.value;
  return (
    <div className="report space-y-5">
      <header className="flex flex-wrap justify-between gap-3">
        <div>
          <h1>
            {user.role === 'admin' && role === 'disaster_admin'
              ? 'Administrator'
              : titles[role] || 'Response dashboard'}
          </h1>
          <p>
            {context
              ? context.disaster.name + ' · ' + context.organization.name
              : 'Personal donation history and delivery progress'}
          </p>
        </div>
        <Button variant="secondary" onClick={() => client.invalidateQueries({ queryKey: ['reports'] })}>
          <RefreshCw size={16} />
          Refresh
        </Button>
      </header>
      <details
        className="report-filters"
        open={window.innerWidth > 600 || !!Object.values(filters).some(Boolean)}
      >
        <summary>Filter records</summary>
        <div className="report-tools mt-2">
          {context && (
            <label>
              Camp
              <select value={filters.camp || ''} onChange={(e) => change('camp', e.target.value)}>
                <option value="">All camps</option>
                {data?.camps.map((c) => (
                  <option value={c._id} key={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {['from', 'to'].map((k) => (
            <label className="capitalize" key={k}>
              {k}
              <input type="date" value={filters[k] || ''} onChange={(e) => change(k, e.target.value)} />
            </label>
          ))}
        </div>
        {context && (
          <p className="text-sm text-[var(--muted)]">
            Dates use UTC. Camp filters apply to households, camps and linked actions. Inventory and
            assignments show current response totals.
          </p>
        )}
      </details>
      {!context && (
        <Link to="/donor-portal" className="action secondary">
          Record donation
        </Link>
      )}
      {summary.isError ? (
        <Failure query={summary} />
      ) : !data ? (
        <LoadingState>Loading dashboard</LoadingState>
      ) : (
        <>
          {role === 'ngo_coordinator' && (
            <Link className="action secondary" to={'/operations?response=' + response}>
              Assigned operation · {context.disaster.name}
            </Link>
          )}
          {context && <Actions data={data} context={context} camp={filters.camp} />}
          {data.ledger && (
            <div className="card">
              <h2>Response ledger</h2>
              {data.ledger}
            </div>
          )}
          {value('Served') !== undefined && (
            <section className="card">
              <h2>Distribution coverage</h2>
              <p>
                {value('Registered households')
                  ? Math.round((100 * value('Served')) / value('Registered households')) +
                    '% served · ' +
                    value('Served') +
                    ' of ' +
                    value('Registered households')
                  : 'No households registered in this selection'}
              </p>
              <progress
                className="w-full"
                max={value('Registered households') || 1}
                value={value('Served')}
                aria-label="Coverage"
              />
            </section>
          )}
          {detail && (
            <section className="card space-y-3">
              <div className="flex justify-between items-center">
                <h2 id="report-detail" className="scroll-mt-40" tabIndex={-1}>
                  {detail}
                </h2>
                <Button variant="secondary" onClick={() => select({})}>
                  Close
                </Button>
              </div>
              {records.isError ? (
                <Failure query={records} />
              ) : !records.data ? (
                <p role="status">Loading records…</p>
              ) : (
                <>
                  {!records.data.records.length && <p>No matching records.</p>}
                  {records.data.records.map((row) => {
                    const [kind, label] = transitions[row.kind] || [];
                    const site = data.camps?.find((c) => c._id === row.camp);
                    return (
                      <article className="report-row" key={row._id}>
                        <strong>
                          {row.name || row.kind || row.movementType || row.householdId || row._id}
                        </strong>
                        {(row.householdId || row.household) && data.role !== 'auditor' && (
                          <Link
                            className="action secondary"
                            to={'?response=' + response + '&household=' + (row.household || row._id)}
                          >
                            Household profile
                          </Link>
                        )}
                        {site && <p>Location · {site.name}</p>}
                        <dl>
                          {Object.entries(row)
                            .filter(([key]) => !['_id', 'name', 'kind', 'camp'].includes(key))
                            .map(([key, v]) => (
                              <div key={key}>
                                <dt>{key.replace(/([A-Z])/g, ' $1')}</dt>
                                <dd>{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</dd>
                              </div>
                            ))}
                        </dl>
                        {role === 'donor' && (
                          <p>
                            Delivered through distribution · {row.distributedQuantity} of {row.quantity}{' '}
                            {row.unit}
                          </p>
                        )}
                        {detail === 'Pending verification' && data.allowed.includes('verify') && (
                          <Button
                            disabled={act.isPending}
                            onClick={() => act.mutate({ kind: 'verify', household: row._id })}
                          >
                            Confirm verification
                          </Button>
                        )}
                        {row.status === 'open' && data.allowed.includes(kind) && (
                          <Button
                            disabled={act.isPending}
                            onClick={() => act.mutate({ kind, parent: row._id })}
                          >
                            {label}
                          </Button>
                        )}
                      </article>
                    );
                  })}
                  {(page > 1 || records.data.more) && (
                    <div className="flex gap-3 items-center">
                      <Button
                        variant="secondary"
                        disabled={page === 1}
                        onClick={() => select({ ...selection, page: page - 1 })}
                      >
                        Previous
                      </Button>
                      {page}
                      <Button
                        variant="secondary"
                        disabled={!records.data.more}
                        onClick={() => select({ ...selection, page: page + 1 })}
                      >
                        Next
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          <section className="report-grid">
            {data.metrics.map(({ label, value }) => (
              <button
                key={label}
                aria-expanded={detail === label}
                onClick={() => (detail === label ? select({}) : open(label))}
              >
                <ArrowUpRight size={16} />
                {label}
                <strong>{value.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong>
              </button>
            ))}
          </section>
          {data.demand && (
            <section className="card space-y-3">
              <h2>Open demand versus available stock</h2>
              {!data.demand.length && <p>No open resource requests.</p>}
              {data.demand.map((r) => (
                <div key={r._id}>
                  <strong>
                    {r.name || 'Archived supply'} · {r.unit}
                  </strong>
                  {['demand', 'available'].map((k) => (
                    <div key={k} className="flex gap-2 items-center">
                      <span className="w-24 capitalize">{k}</span>
                      <progress
                        aria-label={k}
                        className="flex-1 min-w-0"
                        style={{ accentColor: k === 'demand' ? 'var(--action)' : 'var(--teal)' }}
                        value={r[k]}
                        max={Math.max(r.available, r.demand)}
                      />
                      {r[k]}
                    </div>
                  ))}
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
