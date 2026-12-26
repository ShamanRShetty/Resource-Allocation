import { useNavigate } from 'react-router-dom';
import { useSecurity } from './useSecurity';
export default function Redeem() {
  const { notice, submit, busy } = useSecurity();
  const navigate = useNavigate();
  return (
    <form
      className="max-w-lg mx-auto p-6 grid gap-4"
      onSubmit={submit('redeem', 'post', () => navigate('/login', { replace: true }))}
    >
      <h1 className="text-2xl font-bold">Set your password</h1>
      <p>
        Ask your administrator for a one-time code through a verified private channel. Invitations last 24
        hours. Reset codes last 15 minutes.
      </p>
      <label>
        One-time code
        <input className="input" type="password" autoComplete="one-time-code" name="code" required />
      </label>
      <label>
        New passphrase (12 characters minimum)
        <input
          className="input"
          type="password"
          name="password"
          minLength={12}
          autoComplete="new-password"
          required
        />
      </label>
      <button disabled={busy} className="btn-primary">
        Set password and continue to login
      </button>
      <p role="status">{notice}</p>
    </form>
  );
}
