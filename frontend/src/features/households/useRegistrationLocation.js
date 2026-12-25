import { useState } from 'react';
import { reverseGeocode } from '@/services/geocoding';
export function useRegistrationLocation(setValue) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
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
        setValue('location.coordinates', { lat: latitude, lng: longitude });

        // Reverse geocode to get address details
        try {
          const address = await reverseGeocode(latitude, longitude);
          if (!address) throw new Error('Address unavailable');
          for (const [field, value] of Object.entries(address)) setValue('location.' + field, value);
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
  return { gpsLoading, gpsError, getLocation };
}
