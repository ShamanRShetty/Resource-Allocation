/**
 * Tracking Controller
 * 
 * Handles delivery tracking operations
 */

const DeliveryTracking = require('../models/DeliveryTracking');
const Beneficiary = require('../models/Beneficiary');
const AidLog = require('../models/AidLog');
const User = require('../models/User');
const axios = require('axios');

/**
 * @route   POST /api/tracking/create
 * @desc    Create new delivery tracking
 * @access  Private (ngo, admin, field_worker)
 */
exports.createTracking = async (req, res) => {
  try {
    const {
      beneficiaryId,
      aidLogId,
      driverId,
      items,
      origin,
      scheduledDelivery,
      priority,
      vehicleType
    } = req.body;
    
    // Validate beneficiary
    const beneficiary = await Beneficiary.findById(beneficiaryId);
    if (!beneficiary) {
      return res.status(404).json({
        success: false,
        message: 'Beneficiary not found'
      });
    }
    
    // Check location
    if (!beneficiary.location?.coordinates || beneficiary.location.coordinates[0] === 0) {
      return res.status(400).json({
        success: false,
        message: 'Beneficiary location not available'
      });
    }
    
    // Generate tracking ID
    const trackingId = DeliveryTracking.generateTrackingId();
    
    // Calculate route if origin provided
    let totalDistance = 0;
    let estimatedDuration = 0;
    let plannedRoute = null;
    
    if (origin?.coordinates && process.env.MAPBOX_API_KEY) {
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
      } catch (err) {
        console.error('Mapbox routing error:', err.message);
      }
    }
    
    // Fallback distance calculation
    if (totalDistance === 0 && origin?.coordinates) {
      const tracking = new DeliveryTracking();
      totalDistance = tracking.calculateDistance(
        origin.coordinates,
        beneficiary.location.coordinates
      );
      estimatedDuration = (totalDistance / 40) * 60; // Assume 40 km/h average
    }
    
    // Calculate ETA
    const eta = scheduledDelivery 
      ? new Date(scheduledDelivery)
      : new Date(Date.now() + estimatedDuration * 60 * 1000);
    
    // Create tracking record
    const tracking = await DeliveryTracking.create({
      trackingId,
      beneficiary: beneficiaryId,
      aidLog: aidLogId,
      driver: driverId,
      items: items || [],
      vehicle: {
        vehicleType: vehicleType || 'van'
      },
      origin: {
        type: 'Point',
        coordinates: origin?.coordinates || [78.9629, 20.5937],
        address: origin?.address || 'Distribution Center'
      },
      destination: {
        type: 'Point',
        coordinates: beneficiary.location.coordinates,
        address: `${beneficiary.address?.village || ''}, ${beneficiary.address?.district || ''}`.trim() || 'Beneficiary Location'
      },
      currentLocation: {
        type: 'Point',
        coordinates: origin?.coordinates || [78.9629, 20.5937]
      },
      totalDistance,
      distanceRemaining: totalDistance,
      estimatedDuration,
      eta,
      scheduledDelivery: eta,
      priority: priority || beneficiary.priorityLevel || 'MEDIUM',
      plannedRoute: plannedRoute ? plannedRoute : undefined
    });
    
    res.status(201).json({
      success: true,
      message: 'Tracking created successfully',
      tracking: tracking.getPublicTrackingInfo()
    });
  } catch (err) {
    console.error('Create tracking error:', err);
    res.status(500).json({
      success: false,
      message: 'Error creating tracking',
      error: err.message
    });
  }
};

/**
 * @route   GET /api/tracking/:trackingId
 * @desc    Get tracking details (PUBLIC)
 * @access  Public
 */
exports.getTracking = async (req, res) => {
  try {
    const tracking = await DeliveryTracking.findOne({ 
      trackingId: req.params.trackingId 
    })
    .populate('beneficiary', 'name address phone')
    .populate('driver', 'name phone')
    .populate('aidLog');
    
    if (!tracking) {
      return res.status(404).json({
        success: false,
        message: 'Tracking not found'
      });
    }
    
    res.json({
      success: true,
      tracking: tracking.getPublicTrackingInfo()
    });
  } catch (err) {
    console.error('Get tracking error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching tracking',
      error: err.message
    });
  }
};

/**
 * @route   PUT /api/tracking/:trackingId/location
 * @desc    Update delivery location (from driver)
 * @access  Private
 */
exports.updateLocation = async (req, res) => {
  try {
    const { location, speed, accuracy } = req.body;
    
    if (!location || !location.coordinates || location.coordinates.length !== 2) {
      return res.status(400).json({
        success: false,
        message: 'Valid location coordinates required'
      });
    }
    
    const tracking = await DeliveryTracking.findOne({ 
      trackingId: req.params.trackingId 
    });
    
    if (!tracking) {
      return res.status(404).json({
        success: false,
        message: 'Tracking not found'
      });
    }
    
    // Update location
    await tracking.updateLocation(
      location.coordinates,
      speed || 0,
      accuracy || 0
    );
    
    // Emit Socket.io event
    const io = req.app.get('io');
    if (io) {
      io.to(`tracking-${tracking.trackingId}`).emit('location-updated', {
        trackingId: tracking.trackingId,
        location: tracking.currentLocation,
        distanceRemaining: tracking.distanceRemaining,
        eta: tracking.eta,
        timestamp: new Date()
      });
    }
    
    res.json({
      success: true,
      message: 'Location updated',
      tracking: tracking.getPublicTrackingInfo()
    });
  } catch (err) {
    console.error('Update location error:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating location',
      error: err.message
    });
  }
};

/**
 * @route   PUT /api/tracking/:trackingId/status
 * @desc    Update delivery status
 * @access  Private
 */
exports.updateStatus = async (req, res) => {
  try {
    const { status, notes, location } = req.body;
    
    const tracking = await DeliveryTracking.findOne({ 
      trackingId: req.params.trackingId 
    });
    
    if (!tracking) {
      return res.status(404).json({
        success: false,
        message: 'Tracking not found'
      });
    }
    
    await tracking.updateStatus(status, location, notes, req.user.id);
    
    // Emit Socket.io event
    const io = req.app.get('io');
    if (io) {
      io.to(`tracking-${tracking.trackingId}`).emit('status-changed', {
        trackingId: tracking.trackingId,
        status,
        notes,
        timestamp: new Date()
      });
    }
    
    res.json({
      success: true,
      message: 'Status updated',
      tracking: tracking.getPublicTrackingInfo()
    });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({
      success: false,
      message: 'Error updating status',
      error: err.message
    });
  }
};

/**
 * @route   POST /api/tracking/:trackingId/complete
 * @desc    Complete delivery with proof
 * @access  Private (driver)
 */
exports.completeDelivery = async (req, res) => {
  try {
    const { photo, signature, receivedBy, relationship, location } = req.body;
    
    const tracking = await DeliveryTracking.findOne({ 
      trackingId: req.params.trackingId 
    });
    
    if (!tracking) {
      return res.status(404).json({
        success: false,
        message: 'Tracking not found'
      });
    }
    
    const proofData = {
      photo,
      signature,
      receivedBy,
      relationship,
      location: location ? {
        type: 'Point',
        coordinates: location
      } : undefined
    };
    
    await tracking.completeDelivery(proofData, req.user.id);
    
    // Emit Socket.io event
    const io = req.app.get('io');
    if (io) {
      io.to(`tracking-${tracking.trackingId}`).emit('delivery-completed', {
        trackingId: tracking.trackingId,
        timestamp: new Date()
      });
    }
    
    res.json({
      success: true,
      message: 'Delivery completed',
      tracking: tracking.getPublicTrackingInfo()
    });
  } catch (err) {
    console.error('Complete delivery error:', err);
    res.status(500).json({
      success: false,
      message: 'Error completing delivery',
      error: err.message
    });
  }
};

/**
 * @route   GET /api/tracking/driver/:driverId/active
 * @desc    Get active deliveries for a driver
 * @access  Private
 */
exports.getDriverActiveDeliveries = async (req, res) => {
  try {
    const deliveries = await DeliveryTracking.getActiveDeliveriesForDriver(
      req.params.driverId
    );
    
    res.json({
      success: true,
      count: deliveries.length,
      deliveries
    });
  } catch (err) {
    console.error('Get driver deliveries error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching deliveries',
      error: err.message
    });
  }
};

/**
 * @route   GET /api/tracking/status/:status
 * @desc    Get deliveries by status
 * @access  Private (ngo, admin)
 */
exports.getByStatus = async (req, res) => {
  try {
    const deliveries = await DeliveryTracking.getByStatus(req.params.status);
    
    res.json({
      success: true,
      status: req.params.status,
      count: deliveries.length,
      deliveries
    });
  } catch (err) {
    console.error('Get by status error:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching deliveries',
      error: err.message
    });
  }
};

/**
 * @route   POST /api/tracking/:trackingId/simulate
 * @desc    Simulate delivery movement (for testing)
 * @access  Private (admin)
 */
exports.simulateMovement = async (req, res) => {
  try {
    const tracking = await DeliveryTracking.findOne({ 
      trackingId: req.params.trackingId 
    });
    
    if (!tracking) {
      return res.status(404).json({
        success: false,
        message: 'Tracking not found'
      });
    }
    
    // Start simulation
    const io = req.app.get('io');
    let steps = 0;
    const maxSteps = 20;
    
    const currentCoords = tracking.currentLocation.coordinates;
    const destCoords = tracking.destination.coordinates;
    
    const interval = setInterval(async () => {
      steps++;
      
      // Calculate intermediate position
      const progress = steps / maxSteps;
      const newLng = currentCoords[0] + (destCoords[0] - currentCoords[0]) * progress;
      const newLat = currentCoords[1] + (destCoords[1] - currentCoords[1]) * progress;
      
      // Update tracking
      await tracking.updateLocation([newLng, newLat], 45, 10);
      
      // Emit update
      if (io) {
        io.to(`tracking-${tracking.trackingId}`).emit('location-updated', {
          trackingId: tracking.trackingId,
          location: tracking.currentLocation,
          distanceRemaining: tracking.distanceRemaining,
          eta: tracking.eta,
          timestamp: new Date()
        });
      }
      
      // Update status at milestones
      if (steps === 5) {
        await tracking.updateStatus('IN_TRANSIT', null, 'Started journey', req.user.id);
        if (io) {
          io.to(`tracking-${tracking.trackingId}`).emit('status-changed', {
            trackingId: tracking.trackingId,
            status: 'IN_TRANSIT',
            timestamp: new Date()
          });
        }
      }
      
      if (steps === 15) {
        await tracking.updateStatus('OUT_FOR_DELIVERY', null, 'Near destination', req.user.id);
        if (io) {
          io.to(`tracking-${tracking.trackingId}`).emit('status-changed', {
            trackingId: tracking.trackingId,
            status: 'OUT_FOR_DELIVERY',
            timestamp: new Date()
          });
        }
      }
      
      // Complete at end
      if (steps >= maxSteps) {
        clearInterval(interval);
        await tracking.updateStatus('DELIVERED', null, 'Delivered successfully', req.user.id);
        if (io) {
          io.to(`tracking-${tracking.trackingId}`).emit('delivery-completed', {
            trackingId: tracking.trackingId,
            timestamp: new Date()
          });
        }
      }
    }, 2000); // Update every 2 seconds
    
    res.json({
      success: true,
      message: 'Simulation started',
      duration: `${maxSteps * 2} seconds`
    });
  } catch (err) {
    console.error('Simulate movement error:', err);
    res.status(500).json({
      success: false,
      message: 'Error simulating movement',
      error: err.message
    });
  }
};

module.exports = exports;