/*
  WHAT THIS FILE DOES:
  - Beneficiary registration form with offline support
  - FIXED: Camera capture with live preview
  - FIXED: GPS location with reverse geocoding (village/district/region)
  - Saves to IndexedDB when offline, syncs when online
  
  FIXES APPLIED:
  1. Camera now shows live preview before capture
  2. GPS fetches and displays village, district, state, region
  3. Uses free Nominatim API for reverse geocoding
*/

import React, { useState, useRef, useEffect } from 'react';
import { queueBeneficiary } from '../utils/indexedDB';
import { beneficiaryAPI } from '../utils/api';
import SyncButton from '../components/syncButton';
import { useAuth } from '../utils/authContext';

const Register = () => {
  // Form data state
  const { isOnline } = useAuth();
  const [formData, setFormData] = useState({
    name: '',
    age: '',
    gender: 'prefer_not_to_say',
    phone: '',
    idType: 'aadhaar',
    idNumber: '',
    familySize: '',
    needs: [],
    faceImage: '',
    location: {
      village: '',
      district: '',
      state: '',
      region: '',
      coordinates: { lat: null, lng: null }
    }
  });

  // Camera states
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const [openingCamera, setOpeningCamera] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  // GPS states
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  
  // Form states
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState({ type: '', text: '', needsReview: false });
  // Refs for video and canvas
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // Available needs options
  const needsOptions = [
    'Food', 'Water', 'Shelter', 'Medical', 'Clothing', 
    'Sanitation', 'Baby Supplies', 'Elderly Care'
  ];

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [cameraStream]);

  // ==================== CAMERA FUNCTIONS (FIXED) ====================
  
  const startCamera = async () => {
    setCameraError('');
    setOpeningCamera(true);
    setCapturedImage(null);
    
    try {
      // Request camera permission with specific constraints
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user' // Front camera for face capture
        },
        audio: false
      });
      
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      setCameraStream(stream);
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);
    } catch (err) {
      setCameraStream(null);
      console.error('Camera error:', err);
      
      // Provide specific error messages based on error type
      if (err.name === 'NotAllowedError') {
        setCameraError('Camera permission denied. Please allow camera access in your browser settings.');
      } else if (err.name === 'NotFoundError') {
        setCameraError('No camera found on this device.');
      } else if (err.name === 'NotReadableError') {
        setCameraError('Camera is being used by another application.');
      } else {
        setCameraError(`Camera error: ${err.message}`);
      }
    } finally {
      setOpeningCamera(false);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) {
      setCameraError('Camera not ready');
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    // Draw the current video frame to canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Convert canvas to base64 image
    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    
    // Update states
    setCapturedImage(imageData);
    setFormData(prev => ({ ...prev, faceImage: imageData }));
    
    // Stop the camera after capture
    stopCamera();
    
    console.log('Photo captured successfully');
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    setFormData(prev => ({ ...prev, faceImage: '' }));
    startCamera();
  };

  // ==================== GPS FUNCTIONS (FIXED) ====================
  
  const getLocation = () => {
    setGpsLoading(true);
    setGpsError('');

    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser');
      setGpsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        
        // Update coordinates immediately
        setFormData(prev => ({
          ...prev,
          location: {
            ...prev.location,
            coordinates: { lat: latitude, lng: longitude }
          }
        }));

        // Reverse geocode to get address details
        try {
          await reverseGeocode(latitude, longitude);
        } catch (err) {
          console.error('Reverse geocoding failed:', err);
          setGpsError('Got coordinates but could not fetch address details');
        }
        
        setGpsLoading(false);
      },
      (error) => {
        console.error('GPS error:', error);
        
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setGpsError('Location permission denied. Please enable location access.');
            break;
          case error.POSITION_UNAVAILABLE:
            setGpsError('Location information unavailable.');
            break;
          case error.TIMEOUT:
            setGpsError('Location request timed out. Please try again.');
            break;
          default:
            setGpsError('An unknown error occurred.');
        }
        
        setGpsLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  // Reverse geocoding using free Nominatim API
  const reverseGeocode = async (lat, lng) => {
    try {
      // Using OpenStreetMap's Nominatim API (free, no API key needed)
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          signal: AbortSignal.timeout(8000),
          headers: {
            'Accept-Language': 'en',
            'User-Agent': 'ResilienceHub-DisasterRelief/1.0' // Required by Nominatim
          }
        }
      );

      if (!response.ok) {
        throw new Error('Geocoding API request failed');
      }

      const data = await response.json();

      if (data && data.address) {
        const address = data.address;
        
        // Extract location details from response
        // Nominatim returns different fields based on location
        const village = address.village || address.hamlet || address.town || 
                       address.city || address.suburb || address.neighbourhood || '';
        
        const district = address.county || address.state_district || 
                        address.district || address.city_district || '';
        
        const state = address.state || address.province || '';
        
        const region = address.region || address.country || '';

        setFormData(prev => ({
          ...prev,
          location: {
            ...prev.location,
            village: village,
            district: district,
            state: state,
            region: region
          }
        }));

      } else {
        throw new Error('No address data in response');
      }
    } catch (err) {
      console.error('Reverse geocoding error:', err);
      
      // Try backup API (BigDataCloud - also free)
      try {
        const backupResponse = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
          { signal: AbortSignal.timeout(8000) }
        );
        
        if (backupResponse.ok) {
          const backupData = await backupResponse.json();
          
          setFormData(prev => ({
            ...prev,
            location: {
              ...prev.location,
              village: backupData.locality || backupData.city || '',
              district: backupData.localityInfo?.administrative?.[2]?.name || '',
              state: backupData.principalSubdivision || '',
              region: backupData.countryName || ''
            }
          }));
        }
      } catch (backupErr) {
        console.error('Backup geocoding also failed:', backupErr);
        throw err;
      }
    }
  };

  // ==================== FORM HANDLERS ====================
  
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name.includes('.')) {
      const [parent, child] = name.split('.');
      setFormData(prev => ({
        ...prev,
        [parent]: { ...prev[parent], [child]: value }
      }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleNeedsChange = (need) => {
    setFormData(prev => ({
      ...prev,
      needs: prev.needs.includes(need)
        ? prev.needs.filter(n => n !== need)
        : [...prev.needs, need]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitMessage({ type: '', text: '' });

    // Validate required fields
    if (!formData.name.trim()) {
      setSubmitMessage({ type: 'error', text: 'Name is required' });
      setSubmitting(false);
      return;
    }

    try {
      const needsMap = {
        Food: 'food', Water: 'water', Shelter: 'shelter', Medical: 'medicine',
        Clothing: 'clothing', Sanitation: 'hygiene', 'Baby Supplies': 'other', 'Elderly Care': 'other'
      };
      const { village, district, region, coordinates } = formData.location;
      const payload = {
        offlineId: crypto.randomUUID(),
        name: formData.name.trim(),
        age: formData.age === '' ? undefined : Number(formData.age),
        gender: formData.gender,
        phone: formData.phone.trim(),
        nationalId: formData.idNumber.trim(),
        familySize: Number(formData.familySize || 1),
        address: { village, district, region },
        latitude: coordinates.lat,
        longitude: coordinates.lng,
        biometric: formData.faceImage ? { faceImageData: formData.faceImage } : undefined,
        needs: formData.needs.map(label => ({ type: needsMap[label], description: label, quantity: 1 }))
      };

      let queued = !isOnline;
      let needsReview = false;
      if (isOnline) {
        try {
          const response = await beneficiaryAPI.register(payload);
          needsReview = Boolean(response.data.needsReview);
        } catch (error) {
          if (!error.offline) throw error;
          queued = true;
        }
      }
      if (queued) await queueBeneficiary(payload);
      setSubmitMessage({ type: 'success', needsReview, text: queued
        ? 'Saved on this device. Pending server validation.'
        : 'Beneficiary registered' });
      resetForm();
    } catch (err) {
      setSubmitMessage({ type: 'error', text: err.response?.data?.message || err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      age: '',
      gender: 'prefer_not_to_say',
      phone: '',
      idType: 'aadhaar',
      idNumber: '',
      familySize: '',
      needs: [],
      faceImage: '',
      location: {
        village: '',
        district: '',
        state: '',
        region: '',
        coordinates: { lat: null, lng: null }
      }
    });
    setCapturedImage(null);
    stopCamera();
  };
  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--ink)]">
              Beneficiary registration
            </h1>
            <p className="text-[var(--ink-muted)] mt-1">
              Register disaster-affected individuals for aid distribution
            </p>
          </div>
          
          {/* Online/Offline Status */}
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border ${
                isOnline
                  ? 'bg-[var(--mint-tint)] text-[var(--ink)] border-[var(--line-strong)]'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnline ? 'bg-[var(--sea)]' : 'bg-amber-600'
                }`}
              />
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <SyncButton />
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-white border border-[var(--line)] rounded-2xl p-6 sm:p-8 shadow-sm">
          
          {/* Submit Message */}
          {submitMessage.needsReview && (
            <div role="status" aria-live="polite" className="mb-6 p-4 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-sm">
              Possible duplicate. An NGO or admin will review. Aid is paused until then.
            </div>
          )}

          {submitMessage.text && (
            <div
              role={submitMessage.type === 'success' ? 'status' : 'alert'}
              aria-live="polite"
              className={`mb-6 p-4 rounded-lg text-sm border ${
              submitMessage.type === 'success' 
                ? 'bg-[var(--mint-tint)] text-[var(--ink)] border-[var(--line-strong)]'
                : 'bg-red-50 text-red-900 border-red-200'
            }`}>
              {submitMessage.text}
            </div>
          )}

          {/* ==================== CAMERA SECTION (FIXED) ==================== */}
          <fieldset className="mb-8">
            <legend className="block text-base font-medium text-[var(--ink)] mb-3">
              Face photo capture
            </legend>
            
            <div className="bg-[var(--surface-muted)] border border-[var(--line)] rounded-xl p-4">
              {/* Camera Error Message */}
              {cameraError && (
                <div role="alert" className="mb-4 p-3 bg-red-50 text-red-900 border border-red-200 rounded-lg text-sm">
                  {cameraError}
                </div>
              )}

              {/* Video Preview */}
              <div className="relative mb-4">
                {/* Live Video Feed */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full rounded-lg bg-[#143b36] ${capturedImage ? 'hidden' : ''}`}
                  style={{ maxHeight: '400px', objectFit: 'cover' }}
                />
                
                {/* Captured Image Preview */}
                {capturedImage && (
                  <img
                    src={capturedImage}
                    alt="Captured face"
                    className="w-full rounded-lg"
                    style={{ maxHeight: '400px', objectFit: 'cover' }}
                  />
                )}

                {/* Camera overlay guides */}
                {cameraActive && !capturedImage && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-48 h-48 border-2 border-white border-dashed rounded-full opacity-60"></div>
                  </div>
                )}
              </div>

              {/* Hidden canvas for photo capture */}
              <canvas ref={canvasRef} className="hidden" />

              {/* Camera Control Buttons */}
              <div className="flex flex-wrap gap-3">
                {!cameraActive && !capturedImage && (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={openingCamera || submitting}
                    className="btn-primary min-h-[44px] px-5"
                  >
                    Start camera
                  </button>
                )}

                {cameraActive && !capturedImage && (
                  <>
                    <button
                      type="button"
                      onClick={capturePhoto}
                      className="btn-primary min-h-[44px] px-5"
                    >
                      Capture photo
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="btn-secondary min-h-[44px] px-5"
                    >
                      Cancel
                    </button>
                  </>
                )}

                {capturedImage && (
                  <button
                    type="button"
                    onClick={retakePhoto}
                    className="btn-secondary min-h-[44px] px-5"
                  >
                    Retake photo
                  </button>
                )}
              </div>

              {capturedImage && (
                <p role="status" className="text-[var(--sea)] mt-3 text-sm font-medium">
                  Photo captured
                </p>
              )}
            </div>
          </fieldset>

          {/* ==================== GPS LOCATION SECTION (FIXED) ==================== */}
          <fieldset className="mb-8">
            <legend className="block text-base font-medium text-[var(--ink)] mb-3">
              Location details
            </legend>
            
            <div className="bg-[var(--surface-muted)] border border-[var(--line)] rounded-xl p-4">
              {/* GPS Button */}
              <button
                type="button"
                onClick={getLocation}
                disabled={gpsLoading || submitting}
                className="btn-secondary w-full min-h-[44px] flex items-center justify-center gap-2 bg-white border border-[var(--line-strong)] hover:bg-[var(--mint-tint)]"
              >
                {gpsLoading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    <span>Detecting location</span>
                  </>
                ) : (
                  <span>Auto-detect location</span>
                )}
              </button>

              {/* GPS Error Message */}
              {gpsError && (
                <div role="alert" className="mt-3 p-3 bg-red-50 text-red-900 border border-red-200 rounded-lg text-sm">
                  {gpsError}
                </div>
              )}

              {/* Coordinates Display */}
              {formData.location.coordinates.lat != null && (
                <div className="mt-3 p-3 bg-white border border-[var(--line)] rounded-lg text-sm tabular-nums text-[var(--ink-subtle)]">
                  <span className="font-medium text-[var(--ink)]">Coordinates: </span>
                  {formData.location.coordinates.lat.toFixed(6)}, {formData.location.coordinates.lng.toFixed(6)}
                </div>
              )}

              {/* Location Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div>
                  <label htmlFor="reg-village" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                    Village or town
                  </label>
                  <input
                    id="reg-village"
                    type="text"
                    name="location.village"
                    value={formData.location.village}
                    onChange={handleInputChange}
                    placeholder="Auto-detected or manual"
                    className="input"
                  />
                </div>
                
                <div>
                  <label htmlFor="reg-district" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                    District
                  </label>
                  <input
                    id="reg-district"
                    type="text"
                    name="location.district"
                    value={formData.location.district}
                    onChange={handleInputChange}
                    placeholder="Auto-detected or manual"
                    className="input"
                  />
                </div>
                
                <div>
                  <label htmlFor="reg-state" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                    State or province
                  </label>
                  <input
                    id="reg-state"
                    type="text"
                    name="location.state"
                    value={formData.location.state}
                    onChange={handleInputChange}
                    placeholder="Auto-detected or manual"
                    className="input"
                  />
                </div>
                
                <div>
                  <label htmlFor="reg-region" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                    Region or country
                  </label>
                  <input
                    id="reg-region"
                    type="text"
                    name="location.region"
                    value={formData.location.region}
                    onChange={handleInputChange}
                    placeholder="Auto-detected or manual"
                    className="input"
                  />
                </div>
              </div>
            </div>
          </fieldset>

          {/* ==================== PERSONAL INFORMATION ==================== */}
          <div className="mb-8">
            <h3 className="text-base font-medium text-[var(--ink)] mb-4">
              Personal information
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-name" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  Full name *
                </label>
                <input
                  id="reg-name"
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  required
                  placeholder="Full name"
                  className="input"
                />
              </div>
              
              <div>
                <label htmlFor="reg-phone" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  Phone number (optional)
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  placeholder="Phone number"
                  className="input"
                />
              </div>
              
              <div>
                <label htmlFor="reg-age" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  Age
                </label>
                <input
                  id="reg-age"
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleInputChange}
                  min="0"
                  max="120"
                  placeholder="Age"
                  className="input tabular-nums"
                />
              </div>
              
              <div>
                <label htmlFor="reg-gender" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  Gender
                </label>
                <select
                  id="reg-gender"
                  name="gender"
                  value={formData.gender}
                  onChange={handleInputChange}
                  className="input"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>
              
              <div>
                <label htmlFor="reg-id-type" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  ID type
                </label>
                <select
                  id="reg-id-type"
                  name="idType"
                  value={formData.idType}
                  onChange={handleInputChange}
                  className="input"
                >
                  <option value="aadhaar">Aadhaar Card</option>
                  <option value="voter_id">Voter ID</option>
                  <option value="ration_card">Ration Card</option>
                  <option value="other">Other</option>
                </select>
              </div>
              
              <div>
                <label htmlFor="reg-id-number" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  ID number
                </label>
                <input
                  id="reg-id-number"
                  type="text"
                  name="idNumber"
                  value={formData.idNumber}
                  onChange={handleInputChange}
                  placeholder="ID number"
                  className="input tabular-nums"
                />
              </div>
              
              <div>
                <label htmlFor="reg-family-size" className="block text-sm font-medium text-[var(--ink-subtle)] mb-1">
                  Family size
                </label>
                <input
                  id="reg-family-size"
                  type="number"
                  name="familySize"
                  value={formData.familySize}
                  onChange={handleInputChange}
                  min="1"
                  placeholder="Household members"
                  className="input tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* ==================== NEEDS SELECTION ==================== */}
          <div className="mb-8">
            <h3 className="text-base font-medium text-[var(--ink)] mb-4">
              Immediate needs
            </h3>
            
            <div className="flex flex-wrap gap-2">
              {needsOptions.map(need => (
                <button
                  key={need}
                  type="button"
                  aria-pressed={formData.needs.includes(need)}
                  onClick={() => handleNeedsChange(need)}
                  className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                    formData.needs.includes(need)
                      ? 'bg-[var(--sea)] text-white border-[var(--sea)]'
                      : 'bg-[var(--surface-muted)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--mint-tint)]'
                  }`}
                >
                  {need}
                </button>
              ))}
            </div>
          </div>

          {/* ==================== SUBMIT BUTTON ==================== */}
          <button
            type="submit"
            disabled={submitting || gpsLoading || openingCamera}
            className="btn-primary w-full min-h-[48px] text-base font-medium"
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Registering
              </span>
            ) : (
              `${isOnline ? 'Register beneficiary' : 'Save offline'}`
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Register;