import response from '@/assets/response.webp';
import { LogIn, Mail, Lock, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useLogin } from './useLogin';
/**
 * Login Page
 *
 * Allows users to login with email and password.
 * On success, stores auth token and redirects to dashboard.
 */

const Login = () => {
  const {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    loading,
    error,
    handleSubmit,
    quickLogin,
    code,
    setCode
  } = useLogin();
  return (
    <div className="auth-frame">
      <div className="auth-art">
        <img src={response} alt="" />
      </div>
      <div className="auth-form">
        <div>
          <h1>Sign in</h1>
          <p className="mb-6 mt-2">Access your ResilienceHub workspace.</p>

          {import.meta.env.VITE_DEMO === 'true' && ['localhost', '127.0.0.1'].includes(location.hostname) && (
            <div className="mb-6 grid grid-cols-2 gap-2">
              <p className="col-span-2">Local demo · Choose a role without a password</p>
              {Object.entries({
                admin: 'Super administrator',
                disaster: 'Disaster administrator',
                ngo: 'NGO coordinator',
                field: 'Field worker',
                warehouse: 'Warehouse manager',
                volunteer: 'Volunteer',
                donor: 'Donor',
                auditor: 'Auditor'
              }).map(([name, label]) => (
                <button
                  key={name}
                  type="button"
                  disabled={loading}
                  className="action secondary"
                  onClick={() => quickLogin(name)}
                >
                  {label}
                </button>
              ))}
            </div>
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

          {/* Login Form */}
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
        </div>
      </div>
    </div>
  );
};

export default Login;
