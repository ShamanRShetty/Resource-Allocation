import Dispatch from '../components/Dispatch';
import api, { beneficiaryAPI, logisticsAPI } from '../utils/api';
/**
 * Logistics Page - MapLibre Version with OSRM Routing
 * 
 * Features:
 * - Multiple beneficiary selection
 * - Route optimization using free OSRM API
 * - MapLibre GL (no API token needed!)
 * - Supply matching
 */

import React, { useState, useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const Logistics = () => {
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
      const located = households.data.beneficiaries.filter(b =>
        b.location?.coordinates?.length === 2 && b.location.coordinates.every(Number.isFinite));
      setUnavailable(false);
      setError('');
      setBeneficiaries(located);
      setSelectedBeneficiaries(ids => ids.filter(id => located.some(b => b._id === id)));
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
      await api.post('/logistics/allocate', { resourceId, beneficiaryIds: [id], quantityPerBeneficiary: quantity, release });
      await fetchData();
    } catch (error) { setError(error.response?.data.message || 'Reservation failed'); }
    finally { setSavingStock(false); }
  }

  const handleSelectBeneficiary = (beneficiaryId) => {
    clearMap();
    setSelectedBeneficiaries(prev => {
      if (prev.includes(beneficiaryId)) {
        return prev.filter(id => id !== beneficiaryId);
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
      setSelectedBeneficiaries(beneficiaries.map(b => b._id));
    }
  };

  const clearMap = () => {
    setRouteInfo(null);
    if (!map.current) return;
    markersRef.current.forEach(marker => marker.remove());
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
      alert('Please select at least 2 beneficiaries to generate a route');
      return;
    }

    if (!map.current?.isStyleLoaded()) return setError('Map is unavailable. Check connectivity.');
    setError('');
    setGeneratingRoute(true);
    clearMap();

    try {
      const selected = selectedBeneficiaries.map(id => ({ ...beneficiaries.find(b => b._id === id) }));

      // Build coordinates for OSRM API
      // Format: lng,lat;lng,lat;lng,lat
      const coordinates = selected.map(b => {
        const coords = b.location.coordinates;
        return `${coords[0]},${coords[1]}`;
      }).join(';');

      // OSRM Trip orders the intermediate stops, keeping the chosen endpoints.
      // For production, you should host your own OSRM instance
      const osrmUrl = `${import.meta.env.VITE_OSRM_URL || 'https://router.project-osrm.org'}/trip/v1/driving/${coordinates}`;
      
      const response = await fetch(
        `${osrmUrl}?roundtrip=false&source=first&destination=last&overview=full&geometries=geojson&steps=true`
      );

      if (!response.ok) {
        throw new Error('Failed to get route from OSRM');
      }

      const data = await response.json();
      if (!map.current) return;

      if (!data.trips?.length || data.trips.length !== 1) throw new Error('No connected route');
      selected.forEach((stop, i) => { stop.routeIndex = data.waypoints[i].waypoint_index; });
      selected.sort((a,b) => a.routeIndex - b.routeIndex);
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
            'line-color': '#3b82f6',
            'line-width': 5,
            'line-opacity': 0.75
          }
        });

        // Add markers for each beneficiary
        selected.forEach((ben, index) => {
          const el = document.createElement('div');
          el.style.cssText = `
            background-color: ${index === 0 ? '#22c55e' : index === selected.length - 1 ? '#ef4444' : '#3b82f6'};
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
              new maplibregl.Popup({ offset: 25 })
                .setText(`Stop ${index + 1}: ${ben.name} · ${ben.address?.village || 'Unknown'}`)
            )
            .addTo(map.current);

          markersRef.current.push(marker);
        });

        // Fit map to show entire route
        const bounds = new maplibregl.LngLatBounds();
        selected.forEach(ben => {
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
      alert('Failed to generate route. Please try again.');
    } finally {
      setGeneratingRoute(false);
    }
  };

  if (unavailable) return (
    <div className="card max-w-md mx-auto mt-8" role="alert">
      <p>Logistics data unavailable. Refresh before making further changes.</p>
      <button className="btn-primary mt-4" onClick={fetchData}>Retry</button>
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
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-800">Logistics Management</h1>
          <p className="text-gray-600 mt-2">
            Select beneficiaries and generate optimized delivery routes (powered by OSRM)
          </p>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Panel - Beneficiary Selection */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">
                Select Beneficiaries
              </h2>
              <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm">
                {selectedBeneficiaries.length} selected
              </span>
            </div>

            <div className="mb-4 pb-3 border-b">
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedBeneficiaries.length === beneficiaries.length && beneficiaries.length > 0}
                  disabled={generatingRoute}
                  onChange={handleSelectAll}
                  className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
                />
                <span className="ml-3 font-medium text-gray-700">Select All</span>
              </label>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-2">
              {beneficiaries.length === 0 ? (
                <p className="text-gray-500 text-center py-4">
                  No beneficiaries with location data found.
                </p>
              ) : (
                beneficiaries.map((ben, index) => (
                  <label
                    key={ben._id}
                    className={`flex items-center p-3 rounded-lg cursor-pointer transition-all ${
                      selectedBeneficiaries.includes(ben._id)
                        ? 'bg-blue-50 border-2 border-blue-500'
                        : 'bg-gray-50 border-2 border-transparent hover:bg-gray-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedBeneficiaries.includes(ben._id)}
                      disabled={generatingRoute}
                      onChange={() => handleSelectBeneficiary(ben._id)}
                      className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
                    />
                    <div className="ml-3 flex-1">
                      <p className="font-medium text-gray-800">{ben.name}</p>
                      <p className="text-sm text-gray-500">
                        {ben.address?.village || 'Unknown location'}
                        {ben.address?.district && `, ${ben.address.district}`}
                      </p>
                    </div>
                    <span className="text-xs bg-gray-200 px-2 py-1 rounded">
                      #{index + 1}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="mt-6">
              <p className="text-sm text-gray-600 mb-2">Routing sends selected coordinates to OSRM. Confirm road safety locally before travel.</p>
              <button
                title="Routing shares stop coordinates with the configured OSRM provider. Check road safety locally."
                onClick={generateRoute}
                disabled={selectedBeneficiaries.length < 2 || generatingRoute || savingStock}
                className={`w-full py-3 px-6 rounded-lg font-semibold text-white transition-all ${
                  selectedBeneficiaries.length < 2 || generatingRoute
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 active:scale-98'
                }`}
              >
                {generatingRoute ? (
                  <span className="flex items-center justify-center">
                    <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                    </svg>
                    Generating Route...
                  </span>
                ) : (
                  `Generate Route (${selectedBeneficiaries.length} stops)`
                )}
              </button>
              {selectedBeneficiaries.length < 2 && (
                <p className="text-sm text-gray-500 text-center mt-2">
                  Select at least 2 beneficiaries to generate a route
                </p>
              )}
            </div>
          </div>

          {/* Right Panel - Map */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden flex flex-col">
            {routeInfo && (
              <div className="bg-blue-600 text-white p-4 flex justify-around">
                <div className="text-center">
                  <p className="text-2xl font-bold">{routeInfo.stops}</p>
                  <p className="text-sm opacity-90">Stops</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{routeInfo.distance} km</p>
                  <p className="text-sm opacity-90">Total Distance</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{routeInfo.duration} min</p>
                  <p className="text-sm opacity-90">Est. Duration</p>
                </div>
              </div>
            )}

            <div ref={mapContainer} className="flex-1 min-h-[500px]" />

            <div className="p-4 bg-gray-50 border-t">
              <div className="flex space-x-4 text-sm mb-2">
                <span className="flex items-center">
                  <span className="w-4 h-4 rounded-full bg-green-500 mr-2"></span>
                  Start Point
                </span>
                <span className="flex items-center">
                  <span className="w-4 h-4 rounded-full bg-blue-500 mr-2"></span>
                  Waypoint
                </span>
                <span className="flex items-center">
                  <span className="w-4 h-4 rounded-full bg-red-500 mr-2"></span>
                  End Point
                </span>
              </div>
              <p className="text-xs text-gray-500 text-center">
                Powered by MapLibre GL + OSRM - Free & Open Source
              </p>
            </div>
          </div>
        </div>

        <Dispatch households={beneficiaries} />
        <fieldset disabled={savingStock || generatingRoute} className="mt-8 bg-white rounded-xl shadow p-6">
          <h2 className="text-xl font-semibold">Needs and available stock</h2>
          <p className="text-sm text-gray-600 mb-3">Eligible households in priority order. Confirm units and availability before dispatch.</p>
          {matches.map(m => <div key={m.needType} className="py-3 border-t">
            <strong className="capitalize">{m.needType}</strong> · {m.totalNeeded} requested · {m.totalAvailable} available · {m.reservedForEligible} reserved · {Math.max(0,m.gap)} short
            {m.beneficiaries.map((b, i) => {
              const options = supplies.filter(r => r.type === m.needType && !r.isExpired);
              const held = options.find(r => r.reservations?.some(h => h.beneficiary === b.id));
              return <div className="flex items-center flex-wrap gap-2 my-2" key={b.id + i}>
                <span>{b.name} · {b.priority} · {b.quantity} requested</span>
                {held ? <button className="btn-secondary" onClick={() => reserve(held._id, b.id, undefined, true)}>Release {held.name}</button>
                  : options.filter(r => r.availableQuantity >= b.quantity).map(r =>
                    <button className="btn-secondary" key={r._id} onClick={() => reserve(r._id,b.id,b.quantity)}>
                      Reserve {b.quantity} {r.unit} of {r.name}
                    </button>)}
              </div>;
            })}
          </div>)}
          {!matches.length && <p>No eligible requests.</p>}
          <form className="flex flex-wrap gap-2 mt-4" onSubmit={async e => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            try {
              setSavingStock(true);
              await logisticsAPI.addResource({ ...data, quantity: Number(data.quantity) });
              form.reset();
              await fetchData();
            } catch (error) { setError(error.response?.data.message || 'Could not add stock'); }
            finally { setSavingStock(false); }
          }}>
            <input className="input" required name="name" placeholder="Supply name" />
            <select className="input" name="type" aria-label="Supply type">{['water','food','shelter','medicine','hygiene','clothing','other'].map(t => <option key={t}>{t}</option>)}</select>
            <input className="input" required name="quantity" type="number" min="1" placeholder="Quantity" />
            <input className="input" required name="unit" placeholder="Unit (e.g. litres)" />
            <button className="btn-primary">Add stock</button>
          </form>
        </fieldset>
        {/* Supply Matching Section */}
        <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">
            Available Supplies for Distribution
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {supplies.length === 0 ? (
              <p className="text-gray-500 col-span-full text-center py-4">
                No supplies available.
              </p>
            ) : (
              supplies.map(supply => (
                <div 
                  key={supply._id} 
                  className="bg-gray-50 rounded-lg p-4 border border-gray-200"
                >
                  <h3 className="font-semibold text-gray-800">{supply.name}</h3>
                  <p className="text-sm text-gray-500">{supply.type}</p>
                  <div className="mt-2 flex justify-between items-center">
                    <span className="text-lg font-bold text-blue-600">
                      {supply.availableQuantity ?? supply.quantity} {supply.unit}
                    </span>
                    <span className={`px-2 py-1 rounded text-xs ${
                      (supply.availableQuantity ?? supply.quantity) > 100
                        ? 'bg-green-100 text-green-800' 
                        : (supply.availableQuantity ?? supply.quantity) > 20
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-red-100 text-red-800'
                    }`}>
                      {(supply.availableQuantity ?? supply.quantity) > 100 ? 'In Stock' : (supply.availableQuantity ?? supply.quantity) > 20 ? 'Low' : 'Critical'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Logistics;