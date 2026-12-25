export default function LocationFields({
  register,
  submitting,
  gpsLoading,
  gpsError,
  getLocation,
  coordinates
}) {
  return (
    <>
      {/* ==================== GPS LOCATION SECTION (FIXED) ==================== */}
      <fieldset className="mb-8">
        <legend className="block text-base font-medium text-[var(--ink)] mb-3">Location details</legend>

        <div className="bg-[var(--surface-muted)] border border-[var(--line)] rounded-xl p-4">
          {/* GPS Button */}
          <button
            type="button"
            onClick={getLocation}
            disabled={gpsLoading || submitting}
            className="btn-secondary w-full min-h-[44px] flex items-center justify-center gap-2 bg-white border border-[var(--line-strong)] hover:bg-[var(--mint-tint)]"
          >
            {gpsLoading ? (
              <>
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
                <span>Detecting location</span>
              </>
            ) : (
              <span>Auto-detect location</span>
            )}
          </button>

          {/* GPS Error Message */}
          {gpsError && (
            <div
              role="alert"
              className="mt-3 p-3 bg-red-50 text-red-900 border border-red-200 rounded-lg text-sm"
            >
              {gpsError}
            </div>
          )}

          {/* Coordinates Display */}
          {coordinates.lat != null && (
            <div className="mt-3 p-3 bg-white border border-[var(--line)] rounded-lg text-sm tabular-nums text-[var(--ink-subtle)]">
              <span className="font-medium text-[var(--ink)]">Coordinates: </span>
              {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
            </div>
          )}

          {/* Location Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <div>
              <label
                htmlFor="reg-village"
                className="block text-sm font-medium text-[var(--ink-subtle)] mb-1"
              >
                Village or town
              </label>
              <input
                id="reg-village"
                type="text"
                {...register('location.village')}
                placeholder="Auto-detected or manual"
                className="input"
              />
            </div>

            <div>
              <label
                htmlFor="reg-district"
                className="block text-sm font-medium text-[var(--ink-subtle)] mb-1"
              >
                District
              </label>
              <input
                id="reg-district"
                type="text"
                {...register('location.district')}
                placeholder="Auto-detected or manual"
                className="input"
              />
            </div>

            <div>
              <label htmlFor="reg-state" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                State or province
              </label>
              <input
                id="reg-state"
                type="text"
                {...register('location.state')}
                placeholder="Auto-detected or manual"
                className="input"
              />
            </div>

            <div>
              <label htmlFor="reg-region" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                Region or country
              </label>
              <input
                id="reg-region"
                type="text"
                {...register('location.region')}
                placeholder="Auto-detected or manual"
                className="input"
              />
            </div>
          </div>
        </div>
      </fieldset>
    </>
  );
}
