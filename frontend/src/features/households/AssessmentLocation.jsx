import { MapPin, CheckCircle, Loader } from 'lucide-react';
export default function AssessmentLocation({
  register,
  submitting,
  location,
  locationLoading,
  locationError,
  getLocation
}) {
  return (
    <>
      {/* Location */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
          <MapPin className="w-5 h-5 mr-2 text-primary-600" />
          Location
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label htmlFor="field-village" className="label">
              Village
            </label>
            <input id="field-village" type="text" {...register('village')} className="input" />
          </div>
          <div>
            <label htmlFor="field-district" className="label">
              District
            </label>
            <input id="field-district" type="text" {...register('district')} className="input" />
          </div>
          <div>
            <label htmlFor="field-region" className="label">
              Region
            </label>
            <input id="field-region" type="text" {...register('region')} className="input" />
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <button
            type="button"
            onClick={getLocation}
            disabled={locationLoading || submitting}
            className="btn-secondary"
          >
            {locationLoading ? (
              <Loader className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <MapPin className="w-4 h-4 mr-2" />
            )}
            {locationLoading ? 'Getting Location...' : 'Get GPS Location'}
          </button>

          {location && (
            <span className="text-sm text-green-600">
              <CheckCircle className="w-4 h-4 inline mr-1" />
              Location captured ({location.latitude.toFixed(4)}, {location.longitude.toFixed(4)})
            </span>
          )}
          {locationError && <span className="text-sm text-red-600">{locationError}</span>}
        </div>
      </div>
    </>
  );
}
