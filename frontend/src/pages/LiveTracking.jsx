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

import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { formatDistanceToNow } from 'date-fns';
import {
  Package, Truck, MapPin, Clock, CheckCircle, 
  AlertCircle, Navigation, Phone
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const LiveTracking = () => {
  const { trackingId } = useParams();
  
  // State
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  
  // Map refs
  const mapContainer = useRef(null);
  const map = useRef(null);
  const truckMarker = useRef(null);
  const destMarker = useRef(null);
  
  const navigate = useNavigate();
  // Status configuration
  const statusConfig = {
    PACKED: { icon: Package, color: 'blue', label: 'Packed', step: 1 },
    IN_TRANSIT: { icon: Truck, color: 'orange', label: 'In Transit', step: 2 },
    OUT_FOR_DELIVERY: { icon: Navigation, color: 'purple', label: 'Out for Delivery', step: 3 },
    DELIVERED: { icon: CheckCircle, color: 'green', label: 'Delivered', step: 4 },
    CANCELLED: { icon: AlertCircle, color: 'red', label: 'Cancelled', step: 4 },
    FAILED: { icon: AlertCircle, color: 'red', label: 'Failed', step: 4 }
  };
  
  useEffect(() => {
    if (!trackingId) return;
    let active = true;
    let timer;
    setLoading(true);
    setTracking(null);
    async function refresh() {
      try {
        const response = await fetch(API_URL + '/tracking/' + encodeURIComponent(trackingId));
        if (!active) return;
        if (response.status === 404) {
          setTracking(null);
          setError('Tracking not found');
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!active) return;
        setTracking(data.tracking);
        setError(null);
      } catch {
        if (active) setError('Tracking temporarily unavailable');
      } finally {
        if (active) setLoading(false);
      }
      if (active) timer = setTimeout(refresh, 15000);
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [trackingId, attempt]);

  const hasTracking = Boolean(tracking);
  // Initialize MapLibre map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;
    
    // Create MapLibre map - NO API TOKEN NEEDED!
    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: import.meta.env.VITE_MAP_STYLE || 'https://demotiles.maplibre.org/style.json',
      center: [78.9629, 20.5937], // India center
      zoom: 12
    });
    
    // Add navigation controls
    map.current.addControl(new maplibregl.NavigationControl(), 'top-right');
    
    // Add scale control
    map.current.addControl(new maplibregl.ScaleControl(), 'bottom-right');
    
    // Wait for map to load
    map.current.on('load', () => {
      console.log('[MapLibre] Map loaded');
    });
    
    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [loading, hasTracking, trackingId]);
  
  // Update map when tracking data changes
  useEffect(() => {
    if (!map.current || !tracking) return;
    
    // Remove existing markers
    if (truckMarker.current) truckMarker.current.remove();
    if (destMarker.current) destMarker.current.remove();
    
    // Create custom truck marker element
    if (tracking.currentLocation?.coordinates) {
      const truckEl = document.createElement('div');
      truckEl.innerHTML = '🚚';
      truckEl.style.fontSize = '32px';
      truckEl.style.cursor = 'pointer';
      
      truckMarker.current = new maplibregl.Marker({
        element: truckEl,
        anchor: 'center'
      })
        .setLngLat(tracking.currentLocation.coordinates)
        .setPopup(
          new maplibregl.Popup({ offset: 25 })
            .setHTML('<strong>Current Location</strong>')
        )
        .addTo(map.current);
    }
    
    // Create custom destination marker element
    if (tracking.destination?.coordinates) {
      const destEl = document.createElement('div');
      destEl.innerHTML = '📍';
      destEl.style.fontSize = '32px';
      destEl.style.cursor = 'pointer';
      
      destMarker.current = new maplibregl.Marker({
        element: destEl,
        anchor: 'bottom'
      })
        .setLngLat(tracking.destination.coordinates)
        .setPopup(
          new maplibregl.Popup({ offset: 25 })
            .setText(`Destination: ${tracking.destination.address || ''}`)
        )
        .addTo(map.current);
    }
    
    // Draw route line if available
    if (tracking.plannedRoute && tracking.plannedRoute.coordinates) {
      const routeGeoJSON = {
        type: 'Feature',
        properties: {},
        geometry: tracking.plannedRoute
      };
      
      // Remove existing route layer
      if (map.current.getLayer('route')) {
        map.current.removeLayer('route');
      }
      if (map.current.getSource('route')) {
        map.current.removeSource('route');
      }
      
      // Add route source and layer
      map.current.addSource('route', {
        type: 'geojson',
        data: routeGeoJSON
      });
      
      map.current.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#3b82f6',
          'line-width': 5,
          'line-opacity': 0.75
        }
      });
    }
    
    // Fit map to show both markers
    if (tracking.currentLocation?.coordinates && tracking.destination?.coordinates) {
      const bounds = new maplibregl.LngLatBounds();
      bounds.extend(tracking.currentLocation.coordinates);
      bounds.extend(tracking.destination.coordinates);
      map.current.fitBounds(bounds, { padding: 100 });
    }
  }, [tracking]);

  const formatETA = (eta) => {
    if (!eta) return 'Unavailable';
    const etaDate = new Date(eta);
    const now = new Date();
    
    if (etaDate < now) return 'Estimate overdue';
    
    return formatDistanceToNow(etaDate, { addSuffix: true });
  };
  
  const getStatusColor = (status) => {
    return statusConfig[status]?.color || 'gray';
  };
  
  if (!trackingId) return <form className="max-w-md mx-auto p-8 space-y-4" onSubmit={event => {
    event.preventDefault();
    navigate('/track/' + encodeURIComponent(new FormData(event.target).get('code').trim()));
  }}>
    <h1 className="text-2xl font-bold">Track a delivery</h1>
    <input name="code" required pattern=".*\S.*" aria-label="Tracking ID" className="input w-full" placeholder="Tracking ID" />
    <button className="btn-primary">Track delivery</button>
  </form>;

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
            <button className="btn-primary" onClick={() => setAttempt(attempt + 1)}>Retry</button>
          )}
          <Link className="block mt-4 underline" to="/track">Try another ID</Link>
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
              <h1 className="text-xl font-bold text-gray-800">
                Track Your Delivery
              </h1>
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
                  <StatusIcon
                    className="w-6 h-6"
                    style={{ color: getStatusColor(tracking.status) }}
                  />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800">{currentStatus.label}</h3>
                  <p className="text-sm text-gray-500">
                    {tracking.lastUpdate && formatDistanceToNow(new Date(tracking.lastUpdate), { addSuffix: true })}
                  </p>
                </div>
              </div>
              
              {/* ETA & Distance */}
              {!stopped && tracking.status !== 'DELIVERED' && (
                <div className="space-y-3 pt-3 border-t">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estimated Arrival</span>
                    <span className="font-semibold text-blue-600">
                      {formatETA(tracking.eta)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Distance Remaining</span>
                    <span className="font-semibold">
                      {tracking.distanceRemaining == null ? 'Unavailable' : `${tracking.distanceRemaining.toFixed(1)} km`}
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
                  .filter(([key]) => stopped
                    ? key === tracking.status || tracking.statusHistory?.some(h => h.status === key)
                    : key !== 'FAILED' && key !== 'CANCELLED')
                  .map(([key, config]) => {
                    const historyItem = tracking.statusHistory?.find(h => h.status === key);
                    const isActive = tracking.status === key;
                    const isCompleted = !isActive && (stopped || currentStatus.step > config.step);
                    
                    return (
                      <div key={key} className="flex items-start space-x-3">
                        <div className={`mt-1 w-6 h-6 rounded-full flex items-center justify-center ${
                          isCompleted || isActive
                            ? `${isActive && stopped ? 'bg-red-700' : 'bg-primary-700'} text-white`
                            : 'bg-gray-200 text-gray-400'
                        }`}>
                          {isCompleted ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : isActive ? (
                            <config.icon className="w-4 h-4" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-current" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className={`text-sm font-medium ${
                            isActive || isCompleted ? 'text-gray-800' : 'text-gray-400'
                          }`}>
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
                  <img
                    src={tracking.deliveryProof.photo}
                    alt="Delivery"
                    className="rounded-lg border"
                  />
                </div>
              )}
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-gray-600">Received By</p>
                  <p className="font-medium">{tracking.deliveryProof.receivedBy}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Delivered At</p>
                  <p className="font-medium">
                    {new Date(tracking.deliveryProof.timestamp).toLocaleString()}
                  </p>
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