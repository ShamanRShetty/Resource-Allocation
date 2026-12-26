import { useState } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { useDirectory, useSecurity } from './useSecurity';
export default function Account() {
  const { logout, login, token } = useAuth();
  const { notice, submit, busy } = useSecurity();
  const { data, isLoading, refetch } = useDirectory('me');
  const [secret, show] = useState('');
  const user = data?.user;
  if (!user) return <p>{isLoading ? 'Loading profile…' : 'Your account settings require a connection.'}</p>;
  const action = user.mfaEnabled ? 'disable' : secret ? 'confirm' : 'start';
  function end() {
    logout(true);
  }
  return (
    <section className="max-w-xl mx-auto grid gap-5 p-6">
      <h1 className="text-2xl font-bold">My account</h1>
      <p>
        {user.email} · {user.role === 'admin' ? 'Super administrator' : user.role.replaceAll('_', ' ')}
      </p>
      <p role="status" className="sticky top-16 bg-white">
        {notice}
      </p>
      <form
        className="grid gap-3"
        onSubmit={submit('profile', 'put', (result) => {
          login(result.user, token);
          refetch();
        })}
      >
        <label>
          Name
          <input className="input" name="name" required defaultValue={user.name} />
        </label>
        <label>
          Phone
          <input className="input" name="phone" defaultValue={user.phone} />
        </label>
        <button disabled={busy} className="btn-primary">
          Update profile
        </button>
      </form>
      <form className="grid gap-3" onSubmit={submit('change-password', 'put', end)}>
        <h2 className="font-bold">Change password</h2>
        <label>
          Current password
          <input
            className="input"
            type="password"
            name="currentPassword"
            required
            autoComplete="current-password"
          />
        </label>
        <label>
          New passphrase (12 characters minimum)
          <input
            className="input"
            type="password"
            name="newPassword"
            required
            minLength={12}
            autoComplete="new-password"
          />
        </label>
        <button disabled={busy} className="btn-primary">
          Change password and sign out
        </button>
      </form>
      {['admin', 'disaster_admin'].includes(user.role) && (
        <form
          className="grid gap-3"
          onSubmit={submit(
            'mfa/' + action,
            'post',
            action === 'start' ? (result) => show(result.secret) : end
          )}
        >
          <h2 className="font-bold">Authenticator app · {user.mfaEnabled ? 'Enabled' : 'Off'}</h2>
          {secret && (
            <p>
              Enter this setup key privately in your authenticator using time-based codes.{' '}
              <code className="break-all">{secret}</code>
            </p>
          )}
          <label>
            Confirm password
            <input
              className="input"
              type="password"
              name="password"
              required
              autoComplete="current-password"
            />
          </label>
          {action !== 'start' && (
            <label>
              Fresh authenticator code
              <input className="input" name="code" required pattern="[0-9]{6}" autoComplete="one-time-code" />
            </label>
          )}
          <button disabled={busy} className="btn-primary">
            {action === 'start'
              ? 'Set up MFA'
              : action === 'confirm'
                ? 'Enable MFA and sign out'
                : 'Disable MFA and sign out'}
          </button>
        </form>
      )}
    </section>
  );
}
