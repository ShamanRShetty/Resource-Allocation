import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSecurity, useDirectory } from './useSecurity';
import { useAuth } from '@/app/providers/authContext';
import { roles } from './roles';
export default function Access() {
  const { user } = useAuth();
  const { data, isLoading, refetch } = useDirectory('users');
  const events = useDirectory('events');
  const { run, submit, notice, busy } = useSecurity();
  const [ticket, setTicket] = useState(null);
  return (
    <section className="max-w-4xl mx-auto grid gap-5 p-6">
      <h1 className="font-bold text-2xl">Manage access</h1>
      <p>
        After an invitation is accepted, assign a role and read or write access for each response in{' '}
        <Link className="underline" to="/operations">
          Operations → Memberships
        </Link>
        . The membership determines the permissions in that response. Volunteers and auditors require read
        access. A super administrator can manage all accounts and grants.
      </p>
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={submit('invitations', 'post', setTicket)}>
        <label>
          Full name
          <input name="name" required className="input" />
        </label>
        <label>
          Email
          <input type="email" name="email" required className="input" />
        </label>
        <label>
          Account role
          <select name="role" className="input" defaultValue="volunteer">
            {[...roles, 'donor', 'super_admin'].map((role) => (
              <option key={role} value={role}>
                {role.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-primary" disabled={busy || !!ticket}>
          Issue invitation
        </button>
      </form>
      <p role="status">{notice}</p>
      {ticket && (
        <section className="bg-white rounded-lg p-4">
          <p>
            Verify the recipient privately. Send this code separately from the /redeem address. Expires{' '}
            {new Date(ticket.expires).toLocaleString()}.
          </p>
          <code className="break-all">{ticket.code}</code>{' '}
          <button className="underline" onClick={() => setTicket(null)}>
            Hide code
          </button>
        </section>
      )}
      <h2 className="font-bold">Accounts</h2>
      {!data && <p>{isLoading ? 'Loading…' : 'Could not load accounts.'}</p>}
      {data?.users.map((u) => (
        <div className="flex gap-3 flex-wrap border-b py-2" key={u.id}>
          <span className="mr-auto">
            {u.name} · {u.email} · {u.role} · {u.isActive ? 'Active' : 'Suspended'}
          </span>
          {u.id !== user.id && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm('Change account status and revoke sessions?'))
                  run('users/' + u.id + '/toggle-active', {}, 'put', () => refetch());
              }}
            >
              {u.isActive ? 'Suspend' : 'Activate'}
            </button>
          )}
          {u.isActive && (
            <button
              disabled={busy || !!ticket}
              onClick={() => run('users/' + u.id + '/reset', {}, 'post', setTicket)}
            >
              Issue reset code
            </button>
          )}
        </div>
      ))}
      <details>
        <summary>Recent security events</summary>
        {events.data?.map((e) => (
          <p key={e._id}>
            {new Date(e.at).toLocaleString()} · {e.action} · {e.status} · {e.actor || 'Unauthenticated'}
          </p>
        ))}
      </details>
    </section>
  );
}
