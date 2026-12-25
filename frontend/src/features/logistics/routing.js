export async function getTrip(coordinates) {
  // OSRM Trip orders the intermediate stops, keeping the chosen endpoints.
  // For production, you should host your own OSRM instance
  const osrmUrl = `${import.meta.env.VITE_OSRM_URL || 'https://router.project-osrm.org'}/trip/v1/driving/${coordinates}`;

  const response = await fetch(
    `${osrmUrl}?roundtrip=false&source=first&destination=last&overview=full&geometries=geojson&steps=true`
  );

  if (!response.ok) {
    throw new Error('Failed to get route from OSRM');
  }

  return response.json();
}
