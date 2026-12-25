import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import { formatDistanceToNow } from 'date-fns';
import { Package, Truck, CheckCircle, AlertCircle, Navigation } from 'lucide-react';
import { trackingAPI } from '@/services/api';

export function useLiveTracking() {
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
        const response = await trackingAPI.lookup(trackingId);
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
    return () => {
      active = false;
      clearTimeout(timer);
    };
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
        .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML('<strong>Current Location</strong>'))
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
          new maplibregl.Popup({ offset: 25 }).setText(`Destination: ${tracking.destination.address || ''}`)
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

  return {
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
  };
}
