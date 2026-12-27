import SyncButton from '@/offline/SyncButton';
import { useFieldAssessment } from './useFieldAssessment';
import AssessmentDetails from './AssessmentDetails';
import AssessmentLocation from './AssessmentLocation';
import AssessmentCamera from './AssessmentCamera';
import AssessmentNeeds from './AssessmentNeeds';
import { Save, CheckCircle, AlertCircle, Loader } from 'lucide-react';
export default function FieldWorker() {
  const {
    isOnline,
    register,
    submitting,
    locationLoading,
    showCamera,
    syncStatus,
    success,
    needsReviewNotice,
    error,
    loadQueuedRecords,
    handleSubmit,
    assessmentDetails,
    assessmentLocation,
    assessmentCamera,
    assessmentNeeds
  } = useFieldAssessment();
  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Field assessment</h1>
          <p className="text-gray-600">
            {isOnline ? 'Online - data will be saved immediately' : 'Offline - data will sync when online'}
          </p>
        </div>
        <div className="mt-4 md:mt-0">
          <SyncButton onSyncComplete={loadQueuedRecords} />
        </div>
      </div>

      {/* Queue Status */}
      {syncStatus?.totalPending > 0 && (
        <div className="alert-warning mb-6 flex items-center justify-between">
          <span>
            <strong>{syncStatus.totalPending}</strong> beneficiaries waiting to sync
          </span>
        </div>
      )}

      {/* Success/Error Messages */}
      {needsReviewNotice && (
        <div className="mb-6 p-4 bg-yellow-50 border border-yellow-300 rounded-lg text-yellow-800 flex items-start text-sm">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5 text-yellow-600" />
          <div>
            <strong>Possible duplicate. An NGO or admin will review. Aid is paused until then.</strong>
          </div>
        </div>
      )}

      {success && (
        <div className="alert-success mb-6 flex items-center">
          <CheckCircle className="w-5 h-5 mr-2" />
          {success}
        </div>
      )}

      {error && (
        <div className="alert-error mb-6 flex items-center">
          <AlertCircle className="w-5 h-5 mr-2" />
          {error}
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <AssessmentDetails {...assessmentDetails} />
        <AssessmentLocation {...assessmentLocation} />
        <AssessmentCamera {...assessmentCamera} />
        <AssessmentNeeds {...assessmentNeeds} />
        {/* Notes */}
        <div className="card">
          <label htmlFor="assessment-notes" className="label">
            Additional notes
          </label>
          <textarea
            id="assessment-notes"
            {...register('notes')}
            rows={3}
            className="input"
            placeholder="Any additional information..."
          />
        </div>

        {/* Submit Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || locationLoading || showCamera}
            className="btn-primary px-8 py-3"
          >
            {submitting ? (
              <>
                <Loader className="w-5 h-5 animate-spin mr-2" />
                {isOnline ? 'Registering...' : 'Saving Offline...'}
              </>
            ) : (
              <>
                <Save className="w-5 h-5 mr-2" />
                {isOnline ? 'Field assessment' : 'Save Offline'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
