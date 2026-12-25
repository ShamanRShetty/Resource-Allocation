import SyncButton from '@/offline/SyncButton';
import { useRegistration } from './useRegistration';
import RegistrationCamera from './RegistrationCamera';
import LocationFields from './LocationFields';
import PersonalFields from './PersonalFields';
import NeedsPicker from './NeedsPicker';
export default function Register() {
  const {
    isOnline,
    submitting,
    openingCamera,
    gpsLoading,
    submitMessage,
    handleSubmit,
    registrationCamera,
    locationFields,
    personalFields,
    needsPicker
  } = useRegistration();
  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--ink)]">
              Beneficiary registration
            </h1>
            <p className="text-[var(--ink-muted)] mt-1">
              Register disaster-affected individuals for aid distribution
            </p>
          </div>

          {/* Online/Offline Status */}
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border ${
                isOnline
                  ? 'bg-[var(--mint-tint)] text-[var(--ink)] border-[var(--line-strong)]'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[var(--sea)]' : 'bg-amber-600'}`} />
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <SyncButton />
          </div>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[var(--line)] rounded-2xl p-6 sm:p-8 shadow-sm"
        >
          {/* Submit Message */}
          {submitMessage.needsReview && (
            <div
              role="status"
              aria-live="polite"
              className="mb-6 p-4 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-sm"
            >
              Possible duplicate. An NGO or admin will review. Aid is paused until then.
            </div>
          )}

          {submitMessage.text && (
            <div
              role={submitMessage.type === 'success' ? 'status' : 'alert'}
              aria-live="polite"
              className={`mb-6 p-4 rounded-lg text-sm border ${
                submitMessage.type === 'success'
                  ? 'bg-[var(--mint-tint)] text-[var(--ink)] border-[var(--line-strong)]'
                  : 'bg-red-50 text-red-900 border-red-200'
              }`}
            >
              {submitMessage.text}
            </div>
          )}

          <RegistrationCamera {...registrationCamera} />
          <LocationFields {...locationFields} />
          <PersonalFields {...personalFields} />
          <NeedsPicker {...needsPicker} />
          {/* ==================== SUBMIT BUTTON ==================== */}
          <button
            type="submit"
            disabled={submitting || gpsLoading || openingCamera}
            className="btn-primary w-full min-h-[48px] text-base font-medium"
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Registering
              </span>
            ) : (
              `${isOnline ? 'Register beneficiary' : 'Save offline'}`
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
