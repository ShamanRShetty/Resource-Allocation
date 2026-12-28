import { createElement, useState } from 'react';
import {
  ShieldCheck,
  Siren,
  Network,
  ClipboardList,
  Warehouse,
  HandHelping,
  Heart,
  FileCheck2,
  ChevronRight,
  Monitor,
  LoaderCircle
} from 'lucide-react';
import './role-picker.css';
import response from '@/assets/response.webp';
import { LogIn, Mail, Lock, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useLogin } from './useLogin';
/**
 * Login Page
 *
 * Allows users to login with email and password.
 * On success, stores auth token and redirects to dashboard.
 */

const demo = (import.meta.env.LOCAL_ROLES || import.meta.env.VITE_DEMO === 'true') && ['localhost', '127.0.0.1'].includes(location.hostname);
const roles = [
  ['admin', 'Super administrator', 'Accounts and access', ShieldCheck],
  ['disaster', 'Disaster administrator', 'Response oversight', Siren],
  ['ngo', 'NGO coordinator', 'Camps and approvals', Network],
  ['field', 'Field worker', 'Registration and aid', ClipboardList],
  ['warehouse', 'Warehouse manager', 'Stock and shipments', Warehouse],
  ['volunteer', 'Volunteer', 'Assigned tasks', HandHelping],
  ['donor', 'Donor', 'Donations and impact', Heart],
  ['auditor', 'Auditor', 'Reviews and ledger', FileCheck2]
];
const Login = () => {
  const [credentials, setCredentials] = useState(false);
  const [selected, select] = useState(null);
  const picking = demo && !credentials;
  const {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    loading,
    error,
    setError,
    handleSubmit,
    quickLogin,
    code,
    setCode
  } = useLogin();
  return (
    <div className={picking ? 'auth-frame role-mode' : 'auth-frame'}>
      <div className="auth-art">
        <img src={response} alt="" />
      </div>
      <div className="auth-form">
        <div>
          {picking ? (
            <>
              <span className="demo-tag">
                <Monitor size={15} aria-hidden="true" />
                Local demo
              </span>
              <h1>Choose your role</h1>
              <p className="mb-6 mt-2">Choose a dashboard to explore with sample data.</p>
              <div aria-busy={loading} className="role-picker"  role="group" aria-label="Test roles">
                {roles.map(([key, label, description, Icon]) => (
                  <button
                    type="button"
                    key={key}
                    disabled={loading}
                    aria-label={label}
                    aria-describedby={'role-' + key}
                    onClick={() => {
                      select(key);
                      quickLogin(key);
                    }}
                  >
                    <span className="role-icon">
                      {createElement(Icon, { size: 21, "aria-hidden": true })}
                    </span>
                    <span>
                      <strong>{label}</strong>
                      <small id={'role-' + key}>
                        {loading && selected === key ? 'Signing in…' : description}
                      </small>
                    </span>
                    {loading && selected === key ? (
                      <LoaderCircle className="animate-spin" size={17} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={17} aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
              {import.meta.env.LOCAL_ROLES && (
                <p className="role-note" role="status">
                  {loading
                    ? 'Opening your test workspace. The first launch may take a few minutes to download MongoDB.'
                    : 'Test data resets when the frontend restarts. Your regular account stays separate.'}
                </p>
              )}
            </>
          ) : (
            <>
              <h1>Sign in</h1>
              <p className="mb-6 mt-2">Access your ResilienceHub workspace.</p>
            </>
          )}
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start"
            >
              <AlertCircle className="w-5 h-5 text-red-500 mr-2 flex-shrink-0 mt-0.5" />
              <span className="text-red-700 text-sm">{error}</span>
            </div>
          )}

          {!picking && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email Input */}
              <div>
                <label htmlFor="email" className="label">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="input pl-10"
                    required
                    autoComplete="email"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input pl-10 pr-10"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute grid place-items-center right-0 w-11 h-11 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <label className="label">
                Authenticator code (if enabled)
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  className="input"
                />
              </label>
              {new URLSearchParams(location.search).has('expired') && (
                <p role="status">Session expired. Sign in to resume.</p>
              )}
              <a href="/redeem" className="underline">
                Accept invitation or reset password
              </a>
              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary py-3 flex items-center justify-center"
              >
                {loading ? (
                  <>
                    <div className="spinner w-5 h-5 mr-2"></div>
                    Logging in...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5 mr-2" />
                    Sign in
                  </>
                )}
              </button>
            </form>
          )}
          {demo && (
            <button
              type="button"
              disabled={loading}
              className="login-switch"
              onClick={() => {
                setCredentials(!credentials);
                setPassword('');
                setCode('');
                setError('');
              }}
            >
              {picking ? 'Sign in with email instead' : 'Back to test roles'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
