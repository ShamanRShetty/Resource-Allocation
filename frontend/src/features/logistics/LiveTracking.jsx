import { Link } from 'react-router-dom';
import 'maplibre-gl/dist/maplibre-gl.css';
import { formatDistanceToNow } from 'date-fns';
import { Package, Truck, MapPin, CheckCircle, AlertCircle } from 'lucide-react';
import { useLiveTracking } from './useLiveTracking';
/**
 * Live Tracking Page - MapLibre Version
 *
 * Features:
 * - Live map with moving truck icon using MapLibre GL
 * - Periodic status updates
 * - Status timeline (Packed → In Transit → Delivered)
 * - Distance remaining + countdown timer
 * - NO API TOKEN REQUIRED!
 */

const LiveTracking = () => {
  const {
    trackingId,
    tracking,
    loading,
    error,
    attempt,
    setAttempt,
    mapContainer,
    navigate,
    statusConfig,
    formatETA,
    getStatusColor
  } = useLiveTracking();
  if (!trackingId)
    return (
      <form
        className="max-w-md mx-auto p-8 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          navigate('/track/' + encodeURIComponent(new FormData(event.target).get('code').trim()));
        }}
      >
        <h1 className="text-2xl font-bold">
          <Truck aria-hidden="true" />
          Track a delivery
        </h1>
        <p>Enter the tracking ID provided by your relief team to check delivery progress.</p>
        <input
          name="code"
          required
          pattern=".*\S.*"
          aria-label="Tracking ID"
          className="input w-full"
          placeholder="Tracking ID"
        />
        <button className="btn-primary">Track delivery</button>
      </form>
    );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Truck className="w-12 h-12 animate-bounce text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading tracking information...</p>
        </div>
      </div>
    );
  }

  if (!tracking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card max-w-md text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-800 mb-2">{error}</h2>
          {error === 'Tracking not found' ? (
            <p>Check the ID from your relief team.</p>
          ) : (
            <button className="btn-primary" onClick={() => setAttempt(attempt + 1)}>
              Retry
            </button>
          )}
          <Link className="block mt-4 underline" to="/track">
            Try another ID
          </Link>
        </div>
      </div>
    );
  }

  const stopped = ['FAILED', 'CANCELLED'].includes(tracking.status);
  const currentStatus = statusConfig[tracking.status] || {};
  const StatusIcon = currentStatus.icon || Package;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 break-all">
              <h1 className="text-xl font-bold text-gray-800">Track Your Delivery</h1>
              <p className="text-sm text-gray-500">
                Tracking ID: <span className="font-mono font-medium">{trackingId}</span>
              </p>
            </div>

            {error ? (
              <span role="status" className="text-sm text-amber-800">
                Updates paused. Showing the last known status. Retrying automatically.
              </span>
            ) : (
              <span className="flex items-center text-sm text-green-600">
                <span className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse" />
                Updates every 15s
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Status & Details */}
          <div className="lg:col-span-1 space-y-6">
            {/* Current Status */}
            <div className="card">
              <div className="flex items-center space-x-3 mb-4">
                <div
                  className="p-3 rounded-full"
                  style={{ backgroundColor: `${getStatusColor(tracking.status)}20` }}
                >
                  <StatusIcon className="w-6 h-6" style={{ color: getStatusColor(tracking.status) }} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800">{currentStatus.label}</h3>
                  <p className="text-sm text-gray-500">
                    {tracking.lastUpdate &&
                      formatDistanceToNow(new Date(tracking.lastUpdate), { addSuffix: true })}
                  </p>
                </div>
              </div>

              {/* ETA & Distance */}
              {!stopped && tracking.status !== 'DELIVERED' && (
                <div className="space-y-3 pt-3 border-t">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estimated Arrival</span>
                    <span className="font-semibold text-blue-600">{formatETA(tracking.eta)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Distance Remaining</span>
                    <span className="font-semibold">
                      {tracking.distanceRemaining == null
                        ? 'Unavailable'
                        : `${tracking.distanceRemaining.toFixed(1)} km`}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Status Timeline */}
            <div className="card">
              <h3 className="font-semibold text-gray-800 mb-4">Delivery Timeline</h3>
              <div className="space-y-4">
                {Object.entries(statusConfig)
                  .filter(([key]) =>
                    stopped
                      ? key === tracking.status || tracking.statusHistory?.some((h) => h.status === key)
                      : key !== 'FAILED' && key !== 'CANCELLED'
                  )
                  .map(([key, config]) => {
                    const historyItem = tracking.statusHistory?.find((h) => h.status === key);
                    const isActive = tracking.status === key;
                    const isCompleted = !isActive && (stopped || currentStatus.step > config.step);

                    return (
                      <div key={key} className="flex items-start space-x-3">
                        <div
                          className={`mt-1 w-6 h-6 rounded-full flex items-center justify-center ${
                            isCompleted || isActive
                              ? `${isActive && stopped ? 'bg-red-700' : 'bg-primary-700'} text-white`
                              : 'bg-gray-200 text-gray-400'
                          }`}
                        >
                          {isCompleted ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : isActive ? (
                            <config.icon className="w-4 h-4" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-current" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p
                            className={`text-sm font-medium ${
                              isActive || isCompleted ? 'text-gray-800' : 'text-gray-400'
                            }`}
                          >
                            {config.label}
                          </p>
                          {historyItem && (
                            <p className="text-xs text-gray-500">
                              {new Date(historyItem.timestamp).toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Items */}
            <div className="card">
              <h3 className="font-semibold text-gray-800 mb-3">Items</h3>
              <div className="space-y-2">
                {tracking.items?.map((item, index) => (
                  <div key={index} className="flex justify-between text-sm">
                    <span className="text-gray-600">{item.itemName}</span>
                    <span className="font-medium">
                      {item.quantity} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-2">
            <div className="card h-full">
              <h3 className="font-semibold text-gray-800 mb-4 flex items-center">
                <MapPin className="w-5 h-5 mr-2 text-blue-600" />
                Approximate last reported position
              </h3>
              <div ref={mapContainer} className="w-full h-[500px] rounded-lg" />
              <p className="text-xs text-gray-500 mt-2 text-center">
                Powered by MapLibre GL JS - Open Source Mapping
              </p>
            </div>
          </div>
        </div>

        {/* Delivery Proof (if delivered) */}
        {tracking.status === 'DELIVERED' && tracking.deliveryProof && (
          <div className="card mt-6">
            <h3 className="font-semibold text-gray-800 mb-4">Delivery Confirmation</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {tracking.deliveryProof.photo && (
                <div>
                  <p className="text-sm text-gray-600 mb-2">Photo</p>
                  <img src={tracking.deliveryProof.photo} alt="Delivery" className="rounded-lg border" />
                </div>
              )}
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-gray-600">Received By</p>
                  <p className="font-medium">{tracking.deliveryProof.receivedBy}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Delivered At</p>
                  <p className="font-medium">{new Date(tracking.deliveryProof.timestamp).toLocaleString()}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LiveTracking;
