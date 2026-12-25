const { AppError } = require('../../shared/errors');
const Beneficiary = require('../households/Beneficiary.model');
const axios = require('axios');
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
function toRad(degrees) {
  return degrees * (Math.PI / 180);
}

exports.generateRoute = async (input) => {
  const { beneficiaryIds, startLocation } = input.body;

  if (!beneficiaryIds || beneficiaryIds.length === 0) {
    throw new AppError(400, 'Beneficiary IDs are required');
  }

  // Get beneficiaries with locations
  const beneficiaries = await Beneficiary.find({
    _id: { $in: beneficiaryIds },
    location: { $exists: true }
  });

  if (beneficiaries.length === 0) {
    throw new AppError(404, 'No beneficiaries with valid locations found');
  }

  // Extract coordinates
  const coordinates = beneficiaries.map((b) => ({
    longitude: b.location.coordinates[0],
    latitude: b.location.coordinates[1],
    beneficiary: {
      id: b._id,
      name: b.name,
      address: b.address
    }
  }));

  // Add start location if provided
  if (startLocation?.longitude && startLocation?.latitude) {
    coordinates.unshift({
      longitude: startLocation.longitude,
      latitude: startLocation.latitude,
      beneficiary: { name: 'Start Location' }
    });
  }

  // Use Mapbox Directions API if API key is available
  let route = null;

  if (process.env.MAPBOX_API_KEY && coordinates.length > 1) {
    try {
      // Format coordinates for Mapbox (max 25 waypoints)
      const waypointsLimit = Math.min(coordinates.length, 25);
      const waypoints = coordinates.slice(0, waypointsLimit);

      const coordinatesString = waypoints.map((c) => `${c.longitude},${c.latitude}`).join(';');

      const mapboxUrl = `https://api.mapbox.com/directions/v5/mapbox/driving/${coordinatesString}`;

      const response = await axios.get(mapboxUrl, {
        params: {
          access_token: process.env.MAPBOX_API_KEY,
          geometries: 'geojson',
          overview: 'full',
          steps: true
        }
      });

      if (response.data.routes && response.data.routes.length > 0) {
        const mapboxRoute = response.data.routes[0];

        route = {
          distance: mapboxRoute.distance, // meters
          duration: mapboxRoute.duration, // seconds
          geometry: mapboxRoute.geometry,
          legs: mapboxRoute.legs
        };
      }
    } catch {
      require('../../shared/utilities/logger')('routing.fallback', { provider: 'mapbox' }, 'warn');

      // Continue with simple route if Mapbox fails
    }
  }

  // If no Mapbox route, create simple sequential route
  if (!route) {
    // Calculate simple distance (straight line between points)
    let totalDistance = 0;
    for (let i = 1; i < coordinates.length; i++) {
      const dist = calculateDistance(
        coordinates[i - 1].latitude,
        coordinates[i - 1].longitude,
        coordinates[i].latitude,
        coordinates[i].longitude
      );
      totalDistance += dist;
    }

    route = {
      distance: totalDistance * 1000, // convert km to meters
      duration: (totalDistance / 40) * 3600, // assume 40 km/h, convert to seconds
      geometry: {
        type: 'LineString',
        coordinates: coordinates.map((c) => [c.longitude, c.latitude])
      },
      note: 'Simple route (Mapbox not available)'
    };
  }

  return {
    success: true,
    waypoints: coordinates,
    route,
    summary: {
      totalDistance: `${(route.distance / 1000).toFixed(2)} km`,
      estimatedDuration: `${Math.round(route.duration / 60)} minutes`,
      numberOfStops: coordinates.length
    }
  };
};
