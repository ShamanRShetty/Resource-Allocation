import { openDB } from 'idb';
import { getStoredAuth } from '@/lib/auth';
import api from '@/services/api';

function open() {
  return openDB('ResilienceHubOperations', 1, {
    upgrade(db) {
      db.createObjectStore('pending', { keyPath: 'operationId' }).createIndex('scope', [
        'owner',
        'organization',
        'disaster',
        'membership'
      ]);
    }
  });
}
function identity(context) {
  const owner = getStoredAuth()?.user.id;
  if (!owner || owner !== context.user) throw Error('Session changed');
  return [owner, context.organization._id, context.disaster._id, context._id];
}
export async function pending(context) {
  const key = identity(context);
  return (await open()).getAllFromIndex('pending', 'scope', key);
}
export async function enqueue(context, kind, data) {
  const [owner, organization, disaster, membership] = identity(context);
  const operationId = crypto.randomUUID();
  await (await open()).add('pending', { owner, organization, disaster, membership, operationId, kind, data });
}
export async function replay(context) {
  const db = await open();
  for (const record of await pending(context)) {
    const { organization, disaster, ...body } = record;
    if (identity(context)[0] !== body.owner) throw Error('Sign in again');
    if (record.kind === 'registry')
      await api.post('/dashboard/households', record.data, { params: { response: record.membership } });
    else await api.post('/operations/replay', body, { params: { organization, disaster } });
    await db.delete('pending', body.operationId);
  }
}
