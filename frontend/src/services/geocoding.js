export const reverseGeocode = async (lat, lng) => {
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
      const village =
        address.village ||
        address.hamlet ||
        address.town ||
        address.city ||
        address.suburb ||
        address.neighbourhood ||
        '';

      const district =
        address.county || address.state_district || address.district || address.city_district || '';

      const state = address.state || address.province || '';

      const region = address.region || address.country || '';

      return {
        village: village,
        district: district,
        state: state,
        region: region
      };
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

        return {
          village: backupData.locality || backupData.city || '',
          district: backupData.localityInfo?.administrative?.[2]?.name || '',
          state: backupData.principalSubdivision || '',
          region: backupData.countryName || ''
        };
      }
    } catch (backupErr) {
      console.error('Backup geocoding also failed:', backupErr);
      throw err;
    }
  }
};
