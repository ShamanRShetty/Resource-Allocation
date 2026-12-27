import Dispatch from './Dispatch';
import StockForm from '@/features/inventory/StockForm';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useLogistics } from './useLogistics';
/**
 * Logistics Page - MapLibre Version with OSRM Routing
 *
 * Features:
 * - Multiple beneficiary selection
 * - Route optimization using free OSRM API
 * - MapLibre GL (no API token needed!)
 * - Supply matching
 */

const Logistics = () => {
  const {
    beneficiaries,
    selectedBeneficiaries,
    matches,
    supplies,
    loading,
    unavailable,
    savingStock,
    setSavingStock,
    error,
    setError,
    routeInfo,
    generatingRoute,
    mapContainer,
    mapUnavailable,
    fetchData,
    reserve,
    handleSelectBeneficiary,
    handleSelectAll,
    generateRoute
  } = useLogistics();
  if (unavailable)
    return (
      <div className="card max-w-md mx-auto mt-8" role="alert">
        <p>Logistics data unavailable. Refresh before making further changes.</p>
        <button className="btn-primary mt-4" onClick={fetchData}>
          Retry
        </button>
      </div>
    );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <span className="ml-3 text-lg">Loading logistics data...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Logistics management</h1>
          <p className="text-[var(--ink-muted)] mt-1">
            Choose households to plan a route. Check road conditions before dispatch.
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl text-sm mb-4">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Panel - Beneficiary Selection */}
          <div className="bg-white border border-[var(--line)] rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-medium text-[var(--ink)]">Select beneficiaries</h2>
              <span className="text-xs font-medium text-[var(--ink-subtle)] bg-[var(--mint-tint)] px-2.5 py-1 rounded-lg tabular-nums">
                {selectedBeneficiaries.length} selected
              </span>
            </div>

            <div className="mb-3 pb-3 border-b border-[var(--line)]">
              <label className="flex items-center gap-3 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={selectedBeneficiaries.length === beneficiaries.length && beneficiaries.length > 0}
                  disabled={generatingRoute}
                  onChange={handleSelectAll}
                  className="w-4 h-4 rounded border-[var(--border-control)]"
                />
                <span className="text-sm font-medium text-[var(--ink-subtle)]">Select all</span>
              </label>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-2">
              {beneficiaries.length === 0 ? (
                <p className="text-sm text-[var(--ink-muted)] text-center py-6">
                  No households have location data for routing.
                </p>
              ) : (
                beneficiaries.map((ben, index) => (
                  <label
                    key={ben._id}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      selectedBeneficiaries.includes(ben._id)
                        ? 'bg-[var(--mint-tint)] border-[var(--sea)]'
                        : 'bg-[var(--paper)] border-[var(--line)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedBeneficiaries.includes(ben._id)}
                      disabled={generatingRoute}
                      onChange={() => handleSelectBeneficiary(ben._id)}
                      className="w-4 h-4 rounded border-[var(--border-control)]"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">{ben.name}</p>
                      <p className="text-xs text-[var(--ink-muted)] truncate">
                        {ben.address?.village || 'Unknown location'}
                        {ben.address?.district && `, ${ben.address.district}`}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-[var(--ink-muted)] tabular-nums">
                      #{index + 1}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="mt-6">
              <p className="text-xs text-[var(--ink-muted)] mb-3">
                Routing sends selected coordinates to OSRM. Confirm road safety locally before travel.
              </p>
              <button
                title="Routing shares stop coordinates with the configured OSRM provider. Check road safety locally."
                onClick={generateRoute}
                disabled={selectedBeneficiaries.length < 2 || generatingRoute || savingStock}
                className="btn-primary w-full min-h-[44px]"
              >
                {generatingRoute ? (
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
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Generating route
                  </span>
                ) : (
                  `Generate route (${selectedBeneficiaries.length} stops)`
                )}
              </button>
              {selectedBeneficiaries.length < 2 && (
                <p className="text-xs text-[var(--ink-muted)] text-center mt-2">
                  Select at least 2 beneficiaries to generate a route
                </p>
              )}
            </div>
          </div>

          {/* Right Panel - Map */}
          <div className="bg-white border border-[var(--line)] rounded-2xl shadow-sm overflow-hidden flex flex-col">
            {routeInfo && (
              <div className="bg-[var(--sea-deep)] text-white p-4 grid grid-cols-3 text-center tabular-nums">
                <div>
                  <p className="text-xl font-medium">{routeInfo.stops}</p>
                  <p className="text-xs text-[var(--mint-text)]">Stops</p>
                </div>
                <div>
                  <p className="text-xl font-medium">{routeInfo.distance} km</p>
                  <p className="text-xs text-[var(--mint-text)]">Distance</p>
                </div>
                <div>
                  <p className="text-xl font-medium">{routeInfo.duration} min</p>
                  <p className="text-xs text-[var(--mint-text)]">Est. duration</p>
                </div>
              </div>
            )}

            {mapUnavailable && (
              <p role="status" className="map-note">
                Map data unavailable. Check the network before planning a route.
              </p>
            )}
            <div ref={mapContainer} className="flex-1 min-h-[500px]" />

            <div className="p-4 bg-[var(--paper)] border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-subtle)]">
              <div className="flex gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-green-600" />
                  Start
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--sea)]" />
                  Waypoint
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  End
                </span>
              </div>
              <span className="text-[var(--ink-muted)]">MapLibre GL · OSRM</span>
            </div>
          </div>
        </div>

        <Dispatch households={beneficiaries} />

        <fieldset
          disabled={savingStock || generatingRoute}
          className="mt-6 bg-white border border-[var(--line)] rounded-2xl shadow-sm p-6"
        >
          <h2 className="text-base font-medium text-[var(--ink)]">Needs and available stock</h2>
          <p className="text-sm text-[var(--ink-muted)] mt-1 mb-4">
            Eligible households in priority order. Confirm units and availability before dispatch.
          </p>
          {matches.map((m) => (
            <div key={m.needType} className="py-3 border-t border-[var(--line)] text-sm">
              <p className="tabular-nums text-[var(--ink-subtle)]">
                <strong className="capitalize font-medium text-[var(--ink)]">{m.needType}</strong> ·{' '}
                {m.totalNeeded} requested · {m.totalAvailable} available · {m.reservedForEligible} reserved ·{' '}
                {Math.max(0, m.gap)} short
              </p>
              {m.beneficiaries.map((b, i) => {
                const options = supplies.filter((r) => r.type === m.needType && !r.isExpired);
                const held = options.find((r) => r.reservations?.some((h) => h.beneficiary === b.id));
                return (
                  <div className="flex items-center flex-wrap gap-2 mt-2" key={b.id + i}>
                    <span className="text-[var(--ink-subtle)] tabular-nums">
                      {b.name} · {b.priority} · {b.quantity} requested
                    </span>
                    {held ? (
                      <button
                        className="btn-secondary text-xs min-h-[36px]"
                        onClick={() => reserve(held._id, b.id, undefined, true)}
                      >
                        Release {held.name}
                      </button>
                    ) : (
                      options
                        .filter((r) => r.availableQuantity >= b.quantity)
                        .map((r) => (
                          <button
                            className="btn-secondary text-xs min-h-[36px]"
                            key={r._id}
                            onClick={() => reserve(r._id, b.id, b.quantity)}
                          >
                            Reserve {b.quantity} {r.unit} of {r.name}
                          </button>
                        ))
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {!matches.length && <p className="text-sm text-[var(--ink-muted)]">No eligible requests</p>}
          <StockForm setSavingStock={setSavingStock} setError={setError} onSaved={fetchData} />
        </fieldset>

        {/* Supply Matching Section */}
        <div className="mt-6 bg-white border border-[var(--line)] rounded-2xl shadow-sm p-6">
          <h2 className="text-base font-medium text-[var(--ink)] mb-4">Available supplies</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {supplies.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)] col-span-full text-center py-6">
                No supplies available
              </p>
            ) : (
              supplies.map((supply) => {
                const qty = supply.availableQuantity ?? supply.quantity;
                return (
                  <div
                    key={supply._id}
                    className="bg-[var(--paper)] rounded-xl p-4 border border-[var(--line)]"
                  >
                    <h3 className="text-sm font-medium text-[var(--ink)]">{supply.name}</h3>
                    <p className="text-xs text-[var(--ink-muted)] capitalize">{supply.type}</p>
                    <div className="mt-3 flex justify-between items-baseline">
                      <span className="text-lg font-medium text-[var(--ink)] tabular-nums">
                        {qty} {supply.unit}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          qty > 100 ? 'text-green-700' : qty > 20 ? 'text-amber-700' : 'text-red-700'
                        }`}
                      >
                        {qty > 100 ? 'In stock' : qty > 20 ? 'Low' : 'Critical'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Logistics;
