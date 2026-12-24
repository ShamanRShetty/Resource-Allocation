/**
 * Priority Dashboard Page
 * 
 * Features:
 * - Color-coded priority counters (Red/Orange/Yellow/Green)
 * - Live map with colored pins based on vulnerability
 * - Countdown timers for deliveries
 * - Real-time alerts for escalations
 */

import React, { useCallback, useState, useEffect, useRef } from 'react';
import { useAuth } from '../utils/authContext';
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle, Clock, MapPin, Users, TrendingUp,
  RefreshCw, Filter, Download, Bell
} from 'lucide-react';

import api from '../utils/api';


const PriorityDashboard = () => {
  const { user } = useAuth();
  const [updating, setUpdating] = useState(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [mapError, setMapError] = useState(false);
  const mapRequest = useRef(null);
  
  // State
  const [dashboard, setDashboard] = useState(null);
  const [mapData, setMapData] = useState([]);
  const [selectedPriority, setSelectedPriority] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  
  // Map ref
  const mapContainer = useRef(null);
  const map = useRef(null);
  const markersRef = useRef([]);
  
  const [mapReady, setMapReady] = useState(false);
  const hasDashboard = Boolean(dashboard);
  useEffect(() => {
    if (!mapContainer.current || !hasDashboard) return;
    const key = import.meta.env.VITE_MAPTILER_KEY;
    const style = import.meta.env.VITE_MAP_STYLE || (key
      ? `https://api.maptiler.com/maps/streets/style.json?key=${key}`
      : 'https://demotiles.maplibre.org/style.json');
    const instance = new maplibregl.Map({ container: mapContainer.current, style, center: [78.9629, 20.5937], zoom: 4.8 });
    map.current = instance;
    instance.addControl(new maplibregl.NavigationControl(), 'top-right');
    instance.on('load', () => setMapReady(true));
    return () => {
      instance.remove();
      map.current = null;
      setMapReady(false);
    };
  }, [hasDashboard]);

  useEffect(() => {
    if (!map.current || !mapReady) return;
    // Clear old markers
    markersRef.current.forEach(marker => marker.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();

    mapData.forEach(ben => {
      if (ben.location?.coordinates?.length !== 2) return;

      const [lng, lat] = ben.location.coordinates;

      const el = document.createElement('div');
      el.style.cssText = `
        width: 28px; height: 28px;
        background: ${getColorForPriority(ben.priorityColor)};
        border: 3px solid white;
        border-radius: 50%;
        box-shadow: 0 3px 10px rgba(0,0,0,0.4);
        transform: translate(-50%, -50%);
        cursor: pointer;
      `;

      const popup = new maplibregl.Popup({ offset: 15 })
        .setText(`${ben.name} · ${ben.priorityLevel} priority · ${ben.vulnerabilityScore}/100 · ETA ${formatETA(ben.estimatedDelivery)}`);

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map.current);  // ← NO !

      markersRef.current.push(marker);
      bounds.extend([lng, lat]);
    });

    if (!bounds.isEmpty()) {
      map.current.fitBounds(bounds, {
        padding: 80,
        maxZoom: 12,
        duration: 1200
      });
    }
  }, [mapData, mapReady]);
  
  const loadDashboard = useCallback(async () => {
    try {
      const { data } = await api.get('/priority/dashboard');
      setDashboard(data);
      setError(null);
    } catch (err) {
      console.error('Dashboard error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  
  const loadMapData = useCallback(async () => {
    mapRequest.current?.abort();
    const controller = new AbortController();
    mapRequest.current = controller;
    try {
      const { data } = await api.get('/priority/map-data', {
        params: { priorityLevel: selectedPriority },
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      setMapError(false);
      setMapData(data.beneficiaries);
    } catch {
      if (controller.signal.aborted) return;
      setMapData([]);
      setMapError(true);
    }
  }, [selectedPriority]);

  useEffect(() => {
    const refresh = () => { loadDashboard(); loadMapData(); };
    refresh();
    const timer = autoRefresh && setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      mapRequest.current?.abort();
    };
  }, [autoRefresh, loadDashboard, loadMapData]);

  const getColorForPriority = (color) => {
    const colors = {
      red: '#ef4444',
      orange: '#f97316',
      yellow: '#eab308',
      green: '#22c55e'
    };
    return colors[color] || '#6b7280';
  };
  
  const formatETA = (date) => {
    if (!date) return 'Unknown';
    const eta = new Date(date);
    const now = new Date();
    
    if (eta < now) return 'OVERDUE';
    
    return formatDistanceToNow(eta, { addSuffix: true });
  };
  
  const triggerManualUpdate = async () => {
    setUpdating(true);
    setUpdateMessage('');
    try {
      await api.post('/priority/update-all');
      setUpdateMessage('Recalculation started. Refresh later for updated scores.');
    } catch {
      setUpdateMessage('Could not start recalculation. Please retry.');
    } finally {
      setUpdating(false);
    }
  };

  if (!dashboard && error) return (
    <div role="alert" className="card max-w-md mx-auto mt-8">
      <p>{error}</p>
      <button className="btn-primary mt-4" onClick={loadDashboard}>Retry</button>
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
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center">
            <AlertTriangle className="w-8 h-8 mr-3 text-red-500" />
            Priority Dashboard
          </h1>
          <p className="text-gray-600">Vulnerability-based aid prioritization</p>
        </div>
        
        <div className="flex items-center space-x-4">
          <label className="flex items-center text-sm">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="mr-2"
            />
            Auto-refresh (30s)
          </label>
          
          <button onClick={() => { loadDashboard(); loadMapData(); }} className="btn-secondary">
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </button>
          
          {user.role === 'admin' && <button disabled={updating} onClick={triggerManualUpdate} className="btn-primary">
            <TrendingUp className="w-4 h-4 mr-2" />
            Recalculate All
          </button>}
        </div>
      </div>
      
      {updateMessage && <p role="status">{updateMessage}</p>}
      {error && (
        <div className="alert-error mb-6">{error}</div>
      )}
      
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
            onClick={() => { setMapData([]); setSelectedPriority(selectedPriority === level ? null : level); }}
            className={`card text-center transition-all cursor-pointer ${
              selectedPriority === level ? 'ring-4 ring-blue-500' : ''
            }`}
            style={{
              borderLeft: `6px solid ${getColorForPriority(color)}`
            }}
          >
            <div
              className="text-4xl font-bold mb-2"
              style={{ color: getColorForPriority(color) }}
            >
              {data?.count || 0}
            </div>
            <div className="text-sm font-medium text-gray-700">{level}</div>
            <div className="text-xs text-gray-500 mt-1">
              Avg Score: {data?.avgScore || 0}
            </div>
          </button>
        ))}
      </div>
      
      {/* Overdue Alert */}
      {dashboard?.overdue > 0 && (
        <div className="alert-error mb-6 flex items-center">
          <Bell className="w-5 h-5 mr-2 animate-pulse" />
          <strong>{dashboard.overdue}</strong> deliveries are overdue!
        </div>
      )}
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Map */}
        <div className="lg:col-span-2 card">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold">
              Priority Map {selectedPriority && `- ${selectedPriority}`}
            </h3>
            <span className="text-sm text-gray-500">
              {mapError ? 'Map data unavailable' : mapData.length + ' beneficiaries'}
            </span>
          </div>
          
          <div  
  ref={mapContainer} 
  className="w-full rounded-lg border border-gray-300"
  style={{ height: '600px' }}  // ← THIS IS REQUIRED
/>
          
          {/* Legend */}
          <div className="flex items-center justify-center space-x-4 mt-4 text-sm">
            {['red', 'orange', 'yellow', 'green'].map(color => (
              <span key={color} className="flex items-center">
                <span
                  className="w-4 h-4 rounded-full mr-1"
                  style={{ backgroundColor: getColorForPriority(color) }}
                />
                {color.charAt(0).toUpperCase() + color.slice(1)}
              </span>
            ))}
          </div>
        </div>
        
        {/* Urgent Cases */}
        <div className="card">
          <h3 className="text-lg font-semibold mb-4 flex items-center">
            <Clock className="w-5 h-5 mr-2 text-red-500" />
            Urgent Cases
          </h3>
          
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {dashboard?.urgent?.length > 0 ? (
              dashboard.urgent.map(ben => (
                <div
                  key={ben._id}
                  className="p-3 rounded-lg"
                  style={{
                    backgroundColor: `${getColorForPriority(ben.priorityColor)}15`,
                    borderLeft: `4px solid ${getColorForPriority(ben.priorityColor)}`
                  }}
                >
                  <div className="font-medium">{ben.name}</div>
                  <div className="text-sm text-gray-600">
                    Score: {ben.vulnerabilityScore}/100
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    ETA: {formatETA(ben.estimatedDelivery)}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-500 text-center py-4">No urgent cases</p>
            )}
          </div>
        </div>
      </div>
      
      {/* Recent Escalations */}
      {dashboard?.recentEscalations?.length > 0 && (
        <div className="card mt-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center">
            <TrendingUp className="w-5 h-5 mr-2 text-orange-500" />
            Recent Priority Escalations (Last 24h)
          </h3>
          
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="text-left text-sm text-gray-500 border-b">
                  <th className="pb-3">Beneficiary</th>
                  <th className="pb-3">Score</th>
                  <th className="pb-3">Priority</th>
                  <th className="pb-3">ETA</th>
                  <th className="pb-3">Updated</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.recentEscalations.map(ben => (
                  <tr key={ben._id} className="border-b border-gray-100">
                    <td className="py-3">{ben.name}</td>
                    <td className="py-3">
                      <span className="font-bold">{ben.vulnerabilityScore}</span>/100
                    </td>
                    <td className="py-3">
                      <span
                        className="px-2 py-1 rounded text-xs font-bold text-white"
                        style={{ backgroundColor: getColorForPriority(ben.priorityColor) }}
                      >
                        {ben.priorityLevel}
                      </span>
                    </td>
                    <td className="py-3">{formatETA(ben.estimatedDelivery)}</td>
                    <td className="py-3 text-sm text-gray-500">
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