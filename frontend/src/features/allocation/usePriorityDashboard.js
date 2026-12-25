import { useCallback, useState, useEffect, useRef } from 'react';
import { useAuth } from '@/app/providers/authContext';
import maplibregl from 'maplibre-gl';
import { formatDistanceToNow } from 'date-fns';
import { priorityAPI } from '@/services/api';

export function usePriorityDashboard() {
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
    const style =
      import.meta.env.VITE_MAP_STYLE ||
      (key
        ? `https://api.maptiler.com/maps/streets/style.json?key=${key}`
        : 'https://demotiles.maplibre.org/style.json');
    const instance = new maplibregl.Map({
      container: mapContainer.current,
      style,
      center: [78.9629, 20.5937],
      zoom: 4.8
    });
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
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();

    mapData.forEach((ben) => {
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

      const popup = new maplibregl.Popup({ offset: 15 }).setText(
        `${ben.name} · ${ben.priorityLevel} priority · ${ben.vulnerabilityScore}/100 · ETA ${formatETA(ben.estimatedDelivery)}`
      );

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map.current); // ← NO !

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
      const { data } = await priorityAPI.dashboard();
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
      const { data } = await priorityAPI.mapData({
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
    const refresh = () => {
      loadDashboard();
      loadMapData();
    };
    refresh();
    const timer = autoRefresh && setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      mapRequest.current?.abort();
    };
  }, [autoRefresh, loadDashboard, loadMapData]);

  const getColorForPriority = (color) => {
    const colors = {
      red: '#dc2626',
      orange: '#d97706',
      yellow: '#ca8a04',
      green: '#16a34a'
    };
    return colors[color] || '#6b7280';
  };

  const formatPriorityLabel = (level) => (level ? level.charAt(0) + level.slice(1).toLowerCase() : '');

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
      await priorityAPI.recalculate();
      setUpdateMessage('Recalculation started. Refresh later for updated scores.');
    } catch {
      setUpdateMessage('Could not start recalculation. Please retry.');
    } finally {
      setUpdating(false);
    }
  };

  return {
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
  };
}
