import { toast } from '@/components/ui/feed_back';
import { getTrip } from './routing';
import { beneficiaryAPI, logisticsAPI } from '@/services/api';
import { useState, useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

export function useLogistics() {
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [selectedBeneficiaries, setSelectedBeneficiaries] = useState([]);
  const [matches, setMatches] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [savingStock, setSavingStock] = useState(false);
  const [error, setError] = useState('');
  const [routeInfo, setRouteInfo] = useState(null);
  const [generatingRoute, setGeneratingRoute] = useState(false);

  const [mapUnavailable, setMapUnavailable] = useState(false);
  const mapContainer = useRef(null);
  const map = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    fetchData();
  }, []);

  // Initialize MapLibre map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: import.meta.env.VITE_MAP_STYLE || 'https://demotiles.maplibre.org/style.json',
      center: [78.9629, 20.5937],
      zoom: 4
    });

    map.current.on('error', () => setMapUnavailable(true));
    map.current.on('load', () => setMapUnavailable(false));
    map.current.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.current.addControl(new maplibregl.ScaleControl(), 'bottom-right');

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [loading, unavailable]);

  const fetchData = async () => {
    try {
      const [households, plan, stock] = await Promise.all([
        beneficiaryAPI.getAll({ limit: 500, status: 'active' }),
        logisticsAPI.match(),
        logisticsAPI.getResources({ limit: 500, status: 'usable' })
      ]);
      const located = households.data.beneficiaries.filter(
        (b) => b.location?.coordinates?.length === 2 && b.location.coordinates.every(Number.isFinite)
      );
      setUnavailable(false);
      setError('');
      setBeneficiaries(located);
      setSelectedBeneficiaries((ids) => ids.filter((id) => located.some((b) => b._id === id)));
      setMatches(plan.data.matches);
      setSupplies(stock.data.resources);
      setLoading(false);
    } catch (err) {
      console.error('Error fetching data:', err);
      setUnavailable(true);
      setRouteInfo(null);
      setLoading(false);
    }
  };

  async function reserve(resourceId, id, quantity, release = false) {
    setSavingStock(true);
    try {
      setError('');
      await logisticsAPI.allocate(resourceId, [id], quantity, release);
      await fetchData();
    } catch (error) {
      setError(error.response?.data.message || 'Reservation failed');
    } finally {
      setSavingStock(false);
    }
  }

  const handleSelectBeneficiary = (beneficiaryId) => {
    clearMap();
    setSelectedBeneficiaries((prev) => {
      if (prev.includes(beneficiaryId)) {
        return prev.filter((id) => id !== beneficiaryId);
      } else {
        return [...prev, beneficiaryId];
      }
    });
  };

  const handleSelectAll = () => {
    clearMap();
    if (selectedBeneficiaries.length === beneficiaries.length) {
      setSelectedBeneficiaries([]);
    } else {
      setSelectedBeneficiaries(beneficiaries.map((b) => b._id));
    }
  };

  const clearMap = () => {
    setRouteInfo(null);
    if (!map.current) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    if (map.current.getLayer('route')) {
      map.current.removeLayer('route');
    }
    if (map.current.getSource('route')) {
      map.current.removeSource('route');
    }
  };

  /**
   * Generate optimized route using free OSRM API
   * OSRM = Open Source Routing Machine
   * Public demo server: https://router.project-osrm.org/
   */
  const generateRoute = async () => {
    if (selectedBeneficiaries.length < 2) {
      toast('Please select at least 2 beneficiaries to generate a route');
      return;
    }

    if (!map.current?.isStyleLoaded()) return setError('Map is unavailable. Check connectivity.');
    setError('');
    setGeneratingRoute(true);
    clearMap();

    try {
      const selected = selectedBeneficiaries.map((id) => ({ ...beneficiaries.find((b) => b._id === id) }));

      // Build coordinates for OSRM API
      // Format: lng,lat;lng,lat;lng,lat
      const coordinates = selected
        .map((b) => {
          const coords = b.location.coordinates;
          return `${coords[0]},${coords[1]}`;
        })
        .join(';');

      const data = await getTrip(coordinates);
      if (!map.current) return;

      if (!data.trips?.length || data.trips.length !== 1) throw new Error('No connected route');
      selected.forEach((stop, i) => {
        stop.routeIndex = data.waypoints[i].waypoint_index;
      });
      selected.sort((a, b) => a.routeIndex - b.routeIndex);
      if (data.trips.length) {
        const route = data.trips[0];

        // Add route line to map
        const routeGeoJSON = {
          type: 'Feature',
          properties: {},
          geometry: route.geometry
        };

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
            'line-color': '#096c60',
            'line-width': 4,
            'line-opacity': 0.85
          }
        });

        // Add markers for each beneficiary
        selected.forEach((ben, index) => {
          const el = document.createElement('div');
          el.style.cssText = `
            background-color: ${index === 0 ? '#16a34a' : index === selected.length - 1 ? '#dc2626' : '#096c60'};
            width: 30px;
            height: 30px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-weight: bold;
            border: 3px solid white;
            box-shadow: 0 2px 6px rgba(0,0,0,0.3);
            cursor: pointer;
          `;
          el.textContent = index + 1;

          const marker = new maplibregl.Marker({ element: el })
            .setLngLat(ben.location.coordinates)
            .setPopup(
              new maplibregl.Popup({ offset: 25 }).setText(
                `Stop ${index + 1}: ${ben.name} · ${ben.address?.village || 'Unknown'}`
              )
            )
            .addTo(map.current);

          markersRef.current.push(marker);
        });

        // Fit map to show entire route
        const bounds = new maplibregl.LngLatBounds();
        selected.forEach((ben) => {
          bounds.extend(ben.location.coordinates);
        });
        map.current.fitBounds(bounds, { padding: 50 });

        // Set route info
        setRouteInfo({
          distance: (route.distance / 1000).toFixed(2), // Convert to km
          duration: Math.round(route.duration / 60), // Convert to minutes
          stops: selected.length
        });

        console.log('[Logistics] Route generated successfully with OSRM');
      }
    } catch (err) {
      console.error('Error generating route:', err);
      toast('Failed to generate route. Please try again.');
    } finally {
      setGeneratingRoute(false);
    }
  };

  return {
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
  };
}
