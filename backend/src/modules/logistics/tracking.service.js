const { validLocation } = require('./tracking.validator');
const { AppError } = require('../../shared/errors');
const DeliveryTracking = require('./DeliveryTracking.model');
const Beneficiary = require('../households/Beneficiary.model');
const axios = require('axios');

exports.create = async (input) => {
  const { beneficiaryId, driverId, items, origin, scheduledDelivery, priority } = input.body;

  // Get beneficiary
  const beneficiary = await Beneficiary.findById(beneficiaryId);
  if (!beneficiary) {
    throw new AppError(404, 'Beneficiary not found');
  }

  if (
    !beneficiary.isEligibleForAid() ||
    ['pending', 'duplicate'].includes(beneficiary.duplicateReview?.status)
  ) {
    throw new AppError(409, { message: 'Household not eligible for dispatch' });
  }
  if (!validLocation(origin?.coordinates) || !validLocation(beneficiary.location?.coordinates)) {
    throw new AppError(400, 'Dispatch and destination coordinates required');
  }

  // Generate tracking ID
  const trackingId = DeliveryTracking.generateTrackingId();

  // Calculate route using Mapbox (if API key available)
  let totalDistance = 0;
  let estimatedDuration = 0;
  let plannedRoute = null;

  if (process.env.MAPBOX_API_KEY && origin?.coordinates) {
    try {
      const [originLng, originLat] = origin.coordinates;
      const [destLng, destLat] = beneficiary.location.coordinates;

      const mapboxUrl = `https://api.mapbox.com/directions/v5/mapbox/driving/${originLng},${originLat};${destLng},${destLat}`;

      const routeResponse = await axios.get(mapboxUrl, {
        params: {
          access_token: process.env.MAPBOX_API_KEY,
          geometries: 'geojson',
          overview: 'full'
        }
      });

      if (routeResponse.data.routes && routeResponse.data.routes.length > 0) {
        const route = routeResponse.data.routes[0];
        totalDistance = route.distance / 1000; // Convert to km
        estimatedDuration = route.duration / 60; // Convert to minutes
        plannedRoute = route.geometry;
      }
    } catch {
      require('../../shared/utilities/logger')('routing.fallback', { provider: 'mapbox' }, 'warn');
    }
  }

  // Fallback distance calculation
  if (totalDistance === 0 && origin?.coordinates) {
    const tracking = new DeliveryTracking();
    totalDistance = tracking.calculateDistance(origin.coordinates, beneficiary.location.coordinates);
    estimatedDuration = (totalDistance / 40) * 60; // Assume 40 km/h average
  }

  // Calculate ETA
  const eta = scheduledDelivery || new Date(Date.now() + estimatedDuration * 60 * 1000);

  // Create tracking record
  const tracking = await DeliveryTracking.create({
    trackingId,
    statusHistory: [{ status: 'PACKED', updatedBy: input.user.id }],
    beneficiary: beneficiaryId,
    driver: driverId,
    items,
    origin: {
      type: 'Point',
      coordinates: origin?.coordinates || [78.9629, 20.5937],
      address: origin?.address || 'Distribution Center'
    },
    destination: {
      type: 'Point',
      coordinates: beneficiary.location.coordinates,
      address: beneficiary.address?.village || 'Beneficiary Location'
    },
    totalDistance,
    distanceRemaining: totalDistance,
    estimatedDuration,
    eta,
    scheduledDelivery: eta,
    priority: priority || beneficiary.priorityLevel || 'MEDIUM',
    currentLocation: {
      type: 'Point',
      coordinates: origin?.coordinates || [78.9629, 20.5937]
    },
    plannedRoute: plannedRoute || undefined
  });

  return {
    success: true,
    message: 'Tracking created successfully',
    tracking: tracking.getPublicTrackingInfo()
  };
};

exports.lookup = async (input) => {
  const tracking = await DeliveryTracking.findOne({
    trackingId: input.params.trackingId
  })
    .populate('beneficiary', 'name address')
    .populate('driver', 'name phone');

  if (!tracking) {
    throw new AppError(404, 'Tracking not found');
  }

  return {
    success: true,
    tracking: tracking.getPublicTrackingInfo()
  };
};

exports.updateStatus = async (input) => {
  const { status, notes, location } = input.body;

  const tracking = await DeliveryTracking.findOne({
    trackingId: input.params.trackingId
  });

  if (!tracking) {
    throw new AppError(404, 'Tracking not found');
  }

  const next = { PACKED: 'IN_TRANSIT', IN_TRANSIT: 'OUT_FOR_DELIVERY' };
  if (
    ['DELIVERED', 'CANCELLED', 'FAILED'].includes(tracking.status) ||
    ![next[tracking.status], 'FAILED', 'CANCELLED'].includes(status) ||
    !status ||
    (location && !validLocation(location))
  ) {
    throw new AppError(409, { message: 'Invalid transition or coordinates' });
  }
  await tracking.updateStatus(status, location, notes, input.user.id);

  return {
    success: true,
    message: 'Status updated successfully',
    tracking: tracking.getPublicTrackingInfo()
  };
};

exports.complete = (input) => {
  throw new AppError(409, {
    message: 'Complete delivery through verified aid distribution with the tracking ID.'
  });
};

exports.activeForDriver = async (input) => {
  const deliveries = await DeliveryTracking.getActiveDeliveriesForDriver(input.params.driverId);

  return {
    success: true,
    count: deliveries.length,
    deliveries
  };
};

exports.byStatus = async (input) => {
  const deliveries = await DeliveryTracking.getByStatus(input.params.status);

  return {
    success: true,
    status: input.params.status,
    count: deliveries.length,
    deliveries
  };
};
