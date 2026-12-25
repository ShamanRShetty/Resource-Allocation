import 'maplibre-gl/dist/maplibre-gl.css';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, Clock, TrendingUp, RefreshCw, Bell } from 'lucide-react';
import { usePriorityDashboard } from './usePriorityDashboard';
/**
 * Priority Dashboard Page
 *
 * Features:
 * - Color-coded priority counters (Red/Orange/Yellow/Green)
 * - Live map with colored pins based on vulnerability
 * - Countdown timers for deliveries
 * - Real-time alerts for escalations
 */

const PriorityDashboard = () => {
  const {
    user,
    updating,
    updateMessage,
    mapError,
    dashboard,
    mapData,
    setMapData,
    selectedPriority,
    setSelectedPriority,
    loading,
    error,
    autoRefresh,
    setAutoRefresh,
    mapContainer,
    loadDashboard,
    loadMapData,
    getColorForPriority,
    formatPriorityLabel,
    formatETA,
    triggerManualUpdate
  } = usePriorityDashboard();
  if (!dashboard && error)
    return (
      <div role="alert" className="card max-w-md mx-auto mt-8">
        <p>{error}</p>
        <button className="btn-primary mt-4" onClick={loadDashboard}>
          Retry
        </button>
      </div>
    );

  if (loading && !dashboard) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  const dist = dashboard?.distribution?.distribution || {};

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-end mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] flex items-center gap-2">
            <AlertTriangle
              size={20}
              strokeWidth={1.5}
              className="text-[var(--ink-subtle)]"
              aria-hidden="true"
            />
            Priority dashboard
          </h1>
          <p className="text-[var(--ink-muted)] mt-1">Vulnerability-based aid prioritization</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[var(--ink-subtle)] min-h-[44px]">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-[var(--border-control)]"
            />
            Auto-refresh (30s)
          </label>

          <button
            onClick={() => {
              loadDashboard();
              loadMapData();
            }}
            className="btn-secondary min-h-[44px] inline-flex items-center gap-2"
          >
            <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
            Refresh
          </button>

          {user.role === 'admin' && (
            <button
              disabled={updating}
              onClick={triggerManualUpdate}
              className="btn-primary min-h-[44px] inline-flex items-center gap-2"
            >
              <TrendingUp size={16} strokeWidth={1.5} aria-hidden="true" />
              Recalculate all
            </button>
          )}
        </div>
      </div>

      {updateMessage && (
        <p role="status" className="text-sm text-[var(--ink-subtle)] mb-4">
          {updateMessage}
        </p>
      )}
      {error && <div className="alert-error mb-6">{error}</div>}

      {/* Priority Counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { level: 'CRITICAL', color: 'red', data: dist.CRITICAL },
          { level: 'HIGH', color: 'orange', data: dist.HIGH },
          { level: 'MEDIUM', color: 'yellow', data: dist.MEDIUM },
          { level: 'LOW', color: 'green', data: dist.LOW }
        ].map(({ level, color, data }) => (
          <button
            key={level}
            onClick={() => {
              setMapData([]);
              setSelectedPriority(selectedPriority === level ? null : level);
            }}
            className={`card text-left transition-colors cursor-pointer ${
              selectedPriority === level ? 'ring-2 ring-[var(--sea)]' : ''
            }`}
            style={{
              borderLeft: `4px solid ${getColorForPriority(color)}`
            }}
          >
            <div className="text-sm font-medium text-[var(--ink-subtle)]">{formatPriorityLabel(level)}</div>
            <div
              className="text-3xl font-medium tabular-nums my-1"
              style={{ color: getColorForPriority(color) }}
            >
              {data?.count || 0}
            </div>
            <div className="text-xs text-[var(--ink-muted)] tabular-nums">
              Avg score {data?.avgScore || 0}
            </div>
          </button>
        ))}
      </div>

      {/* Overdue Alert */}
      {dashboard?.overdue > 0 && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-center gap-2 text-sm">
          <Bell size={16} strokeWidth={1.5} aria-hidden="true" />
          <span className="tabular-nums">
            <strong>{dashboard.overdue}</strong> deliveries are overdue
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Map */}
        <div className="lg:col-span-2 card">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-base font-medium text-[var(--ink)]">
              Priority map{selectedPriority ? ` · ${formatPriorityLabel(selectedPriority)}` : ''}
            </h3>
            <span className="text-sm text-[var(--ink-muted)] tabular-nums">
              {mapError ? 'Map data unavailable' : `${mapData.length} beneficiaries`}
            </span>
          </div>

          <div
            ref={mapContainer}
            className="w-full rounded-lg border border-[var(--line)]"
            style={{ height: '600px' }}
          />

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-4 mt-4 text-sm text-[var(--ink-subtle)]">
            {[
              ['red', 'Critical'],
              ['orange', 'High'],
              ['yellow', 'Medium'],
              ['green', 'Low']
            ].map(([color, label]) => (
              <span key={color} className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: getColorForPriority(color) }}
                />
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* Urgent Cases */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4 flex items-center gap-2">
            <Clock size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Urgent cases
          </h3>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {dashboard?.urgent?.length > 0 ? (
              dashboard.urgent.map((ben) => (
                <div
                  key={ben._id}
                  className="p-3 rounded-lg bg-[var(--paper)] border border-[var(--line)]"
                  style={{
                    borderLeft: `3px solid ${getColorForPriority(ben.priorityColor)}`
                  }}
                >
                  <div className="font-medium text-[var(--ink)]">{ben.name}</div>
                  <div className="text-sm text-[var(--ink-subtle)] tabular-nums">
                    Score {ben.vulnerabilityScore}/100
                  </div>
                  <div className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
                    ETA {formatETA(ben.estimatedDelivery)}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-[var(--ink-muted)] text-center py-6 text-sm">No urgent cases</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Escalations */}
      {dashboard?.recentEscalations?.length > 0 && (
        <div className="card mt-6">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4 flex items-center gap-2">
            <TrendingUp size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Recent escalations (last 24h)
          </h3>

          <div className="overflow-x-auto">
            <table className="min-w-full tabular-nums">
              <thead>
                <tr className="text-left text-xs font-medium text-[var(--ink-muted)] border-b border-[var(--line)]">
                  <th className="pb-3 pr-4">Beneficiary</th>
                  <th className="pb-3 pr-4">Score</th>
                  <th className="pb-3 pr-4">Priority</th>
                  <th className="pb-3 pr-4">ETA</th>
                  <th className="pb-3">Updated</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.recentEscalations.map((ben) => (
                  <tr key={ben._id} className="border-b border-[var(--line)] last:border-b-0 text-sm">
                    <td className="py-3 pr-4 text-[var(--ink)]">{ben.name}</td>
                    <td className="py-3 pr-4 text-[var(--ink-subtle)]">
                      <span className="font-medium text-[var(--ink)]">{ben.vulnerabilityScore}</span>/100
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: getColorForPriority(ben.priorityColor) }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: getColorForPriority(ben.priorityColor) }}
                        />
                        {formatPriorityLabel(ben.priorityLevel)}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[var(--ink-subtle)]">{formatETA(ben.estimatedDelivery)}</td>
                    <td className="py-3 text-[var(--ink-muted)]">
                      {formatDistanceToNow(new Date(ben.lastScoreUpdate), { addSuffix: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default PriorityDashboard;
