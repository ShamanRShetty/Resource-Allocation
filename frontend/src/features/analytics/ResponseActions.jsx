import Wizard from '../households/registry/Wizard';
import Directory from '../households/registry/Directory';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Modal } from '@/components/ui/Kit';
import { toast } from '@/components/ui/feed_back';
import { pending, replay } from '@/offline/scopedQueue';
import api from '@/services/api';
const labels = {
  register: 'Register household',
  search: 'Search household',
  scan: 'Scan QR card',
  distribute: 'Distribute aid',
  emergency: 'Report emergency',
  damage: 'Record damage',
  request: 'Request supplies',
  duplicate: 'Flag duplicate',
  task: 'Assign task',
  discrepancy: 'Report discrepancy',
  incoming: 'Log incoming shipment',
  outgoing: 'Log dispatch',
  stock: 'Add stock'
};
const needsHousehold = ['damage', 'duplicate', 'distribute'];
export default function Actions({ context, data, camp }) {
  const [, navigate] = useSearchParams();
  const show = (household) => navigate({ response: context._id, household });
  const [kind, set] = useState('');
  const client = useQueryClient();
  const params = { disaster: context.disaster._id, organization: context.organization._id };
  const field = data.role === 'field_worker';
  const writable = data.allowed.includes('distribute');
  const queue = useQuery({
    queryKey: ['operations', 'queue', context._id],
    enabled: field || writable,
    networkMode: 'always',
    queryFn: async () => (await pending(context)).length
  });
  function refresh() {
    if (!navigator.onLine) {
      queue.refetch();
      return;
    }
    for (const key of ['reports', 'operations', 'notifications'])
      client.invalidateQueries({ queryKey: [key] });
  }
  const sync = useMutation({ mutationFn: () => replay(context), onSettled: refresh });
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async (form) => {
      const body = Object.fromEntries(form);
      if (kind === 'stock') {
        if (!body.expiryDate) delete body.expiryDate;
        await api.post(
          '/operations/resources',
          { ...body, quantity: Number(body.quantity), minimumStock: Number(body.minimumStock) },
          { params }
        );
      } else {
        if (needsHousehold.includes(kind)) {
          const { data: result } = await api.get('/dashboard', {
            params: { response: context._id, detail: 'Registered households', search: body.household.trim() }
          });
          if (!result.records[0]) throw Error('No matching household in this response.');
          body.household = result.records[0]._id;
        }
        if (body.quantity) body.quantity = Number(body.quantity);
        await api.post('/dashboard', { kind, ...body }, { params: { response: context._id } });
      }
      return 'Saved to response';
    },
    onSuccess: (message) => {
      if (message) toast(message);
      set('');
      refresh();
    }
  });
  const choices = [
    ...(writable ? ['register'] : []),
    ...(field || writable || ['ngo_coordinator', 'disaster_admin'].includes(data.role)
      ? ['search', 'scan']
      : []),
    ...data.allowed.filter((k) => labels[k]),
    ...(data.allowed.includes('incoming') ? ['stock'] : [])
  ];
  if (!choices.length) return null;
  const options = (title, name, rows, optional = false) => (
    <label>
      {title}
      <select name={name} required={!optional} defaultValue={name === 'camp' ? camp || '' : ''}>
        <option value="">{optional ? 'Unassigned' : 'Choose ' + title.toLowerCase()}</option>
        {rows.map((row) => (
          <option key={row._id} value={row._id}>
            {row.name}
          </option>
        ))}
      </select>
    </label>
  );
  const num = (title, name, min = 0, max = 1e9, step = 1) => (
    <label>
      {title}
      <input name={name} type="number" min={min} max={max} step={step} required />
    </label>
  );
  const buttons = (
    <div className="report-tools">
      {choices.map((k) => (
        <Button
          key={k}
          variant={k === 'register' ? 'primary' : 'secondary'}
          onClick={() => {
            save.reset();
            set(k);
          }}
        >
          {labels[k]}
        </Button>
      ))}
    </div>
  );
  return (
    <>
      {(field || writable) && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Synchronization centre</h2>
            <p role="status">
              {queue.isError
                ? 'Queue unavailable'
                : queue.data === undefined
                  ? 'Checking device…'
                  : queue.data + ' pending in this response'}
            </p>
            {sync.isError && <p role="alert">Sync failed. Records remain on this device.</p>}
          </div>
          <Button disabled={!queue.data || sync.isPending || !navigator.onLine} onClick={() => sync.mutate()}>
            Sync now
          </Button>
        </div>
      )}
      {choices.length > 8 ? (
        <details className="card">
          <summary className="cursor-pointer font-semibold">
            Response actions · households, supplies and assignments
          </summary>
          <div className="mt-4">{buttons}</div>
        </details>
      ) : (
        buttons
      )}
      {kind === 'register' ? (
        <Wizard
          context={context}
          camps={data.camps}
          camp={camp}
          close={() => set('')}
          done={(result) => {
            set('');
            refresh();
            if (result) {
              if (result.duplicate) toast('Possible duplicate sent for supervisor review');
              show(result.id);
            } else toast('Registration queued on this device');
          }}
        />
      ) : ['search', 'scan'].includes(kind) ? (
        <Directory
          response={context._id}
          camps={data.camps}
          scan={kind === 'scan'}
          close={() => set('')}
          show={show}
        />
      ) : (
        kind && (
          <Modal
            title={labels[kind]}
            close={() => {
              if (!save.isPending) set('');
            }}
          >
            <form
              className="report-form space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(new FormData(e.currentTarget));
              }}
            >
              {['emergency', 'task', 'request'].includes(kind) && options('Camp', 'camp', data.camps)}
              {needsHousehold.includes(kind) && (
                <label>
                  Household ID
                  <input required pattern=".*\S.*" name="household" />
                </label>
              )}
              {kind === 'task' &&
                options(
                  'Volunteer',
                  'assignee',
                  data.volunteers.filter((v) => v.user).map((v) => v.user)
                )}
              {['request', 'distribute'].includes(kind) &&
                options(
                  'Supply',
                  'resource',
                  data.resources.map((r) => ({ ...r, name: r.name + ' · ' + r.available + ' ' + r.unit }))
                )}
              {kind === 'stock' && (
                <>
                  {options('Warehouse', 'warehouse', data.warehouses)}
                  <label>
                    Supply name
                    <input name="name" required />
                  </label>
                  <label>
                    Category
                    <select name="type">
                      {[
                        'food',
                        'water',
                        'shelter',
                        'medicine',
                        'clothing',
                        'hygiene',
                        'equipment',
                        'cash',
                        'other'
                      ].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Unit
                    <input required name="unit" />
                  </label>
                  {num('Low stock threshold', 'minimumStock')}
                  <label>
                    Expiry date
                    <input type="date" name="expiryDate" />
                  </label>
                </>
              )}
              {['request', 'distribute', 'stock'].includes(kind) && num('Quantity', 'quantity', 1)}
              {['task', 'damage', 'emergency', 'duplicate', 'discrepancy', 'incoming', 'outgoing'].includes(
                kind
              ) && (
                <label>
                  {kind === 'task' ? 'Instructions' : 'Details'}
                  <textarea name="note" className="w-full" required maxLength={300} />
                </label>
              )}
              {kind === 'emergency' && (
                <p>
                  This sends a report to response managers. Contact emergency services for immediate help.
                </p>
              )}
              {kind === 'task' && !data.volunteers.some((v) => v.user) && (
                <p>No volunteer assigned. Ask an administrator to add a volunteer membership.</p>
              )}
              {((kind === 'stock' && !data.warehouses.length) ||
                (['task', 'request', 'emergency'].includes(kind) && !data.camps.length)) && (
                <Link to={'/operations?response=' + context._id}>Manage locations in Operations</Link>
              )}
              {['request', 'distribute'].includes(kind) && !data.resources.length && (
                <p>Ask a warehouse manager to add stock first.</p>
              )}
              {save.isError && <p role="alert">{save.error.response?.data?.message || save.error.message}</p>}
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Working…' : labels[kind]}
              </Button>
            </form>
          </Modal>
        )
      )}
    </>
  );
}
