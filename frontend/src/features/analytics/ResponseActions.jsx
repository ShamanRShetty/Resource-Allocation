import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Modal } from '@/components/ui/Kit';
import { toast } from '@/components/ui/feed_back';
import { pending, enqueue, replay } from '@/offline/scopedQueue';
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
async function scan(file) {
  const { default: decode } = await import('jsqr');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const result = decode(
    ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    canvas.width,
    canvas.height
  );
  if (!result?.data || result.data.length > 256)
    throw Error('No household QR found. Try another photo or enter the ID.');
  return result.data;
}
export default function Actions({ context, data, open, camp }) {
  const [kind, set] = useState('');
  const client = useQueryClient();
  const params = { disaster: context.disaster._id, organization: context.organization._id };
  const field = data.role === 'field_worker';
  const writable = data.allowed.includes('distribute');
  const queue = useQuery({
    queryKey: ['operations', 'queue', context._id],
    enabled: field,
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
      if (kind === 'scan' || kind === 'search') {
        open('Registered households', kind === 'scan' ? await scan(body.photo) : body.householdId.trim());
        return;
      }
      if (kind === 'register') {
        const { longitude, latitude, ...rest } = body;
        const record = {
          ...rest,
          familySize: Number(body.familySize),
          dependents: Number(body.dependents),
          vulnerabilityScore: Number(body.vulnerabilityScore),
          location: { type: 'Point', coordinates: [Number(longitude), Number(latitude)] }
        };
        if (record.dependents > record.familySize) throw Error('Dependents cannot exceed household size.');
        if (!record.camp) delete record.camp;
        if (!navigator.onLine) {
          await enqueue(context, 'households', record);
          return 'Queued on this device';
        }
        await api.post('/operations/households', record, { params });
      } else if (kind === 'stock') {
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
    ...(field || writable ? ['search', 'scan'] : []),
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
      {field && (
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
      {kind && (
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
            {['search', 'register'].includes(kind) && (
              <label>
                Household ID
                <input required pattern=".*\S.*" maxLength={256} name="householdId" />
              </label>
            )}
            {kind === 'scan' && (
              <label>
                Photo of QR containing the household ID
                <input required type="file" accept="image/*" capture="environment" name="photo" />
              </label>
            )}
            {kind === 'register' && (
              <>
                <label>
                  Name
                  <input required name="name" />
                </label>
                {num('Family size', 'familySize', 1)}
                {num('Dependents', 'dependents')}
                {num('Assessed vulnerability score', 'vulnerabilityScore', 0, 100)}
                {num('Longitude', 'longitude', -180, 180, 'any')}
                {num('Latitude', 'latitude', -90, 90, 'any')}
              </>
            )}
            {['register', 'emergency', 'task', 'request'].includes(kind) &&
              options('Camp', 'camp', data.camps, kind === 'register')}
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
              <p>This sends a report to response managers. Contact emergency services for immediate help.</p>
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
      )}
    </>
  );
}
