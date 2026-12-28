import { confirmFaceConsent } from '../households/consent';
import { User, CheckCircle, AlertCircle, Camera, Loader, X, ShieldAlert, FileText } from 'lucide-react';
export default function RecipientVerification({
  isOnline,
  user,
  selectedBeneficiary,
  trackingId,
  setTrackingId,
  verified,
  setVerified,
  verificationMethod,
  setVerificationMethod,
  manualReason,
  setManualReason,
  showManualInput,
  setShowManualInput,
  showCamera,
  cameraLoading,
  verifyingBiometric,
  biometricResult,
  setBiometricResult,
  videoRef,
  startCamera,
  stopCamera,
  captureAndVerify,
  handleManualVerify,
  hasFaceEnrolled,
  isPendingReview,
  isPossibleReview
}) {
  return (
    <>
      {/* Selected Beneficiary */}
      {selectedBeneficiary && (
        <div className="card space-y-4">
          <h3 className="text-lg font-semibold flex items-center">
            <User className="w-5 h-5 mr-2 text-primary-600" />
            Selected Beneficiary
          </h3>

          <div className="space-y-1 text-sm">
            <label>
              Tracking ID for dispatched aid (optional for walk-ins)
              <input
                className="input w-full"
                value={trackingId}
                onChange={(e) => setTrackingId(e.target.value)}
              />
            </label>
            <p>
              <strong>Name:</strong> {selectedBeneficiary.name}
            </p>
            <p>
              <strong>ID:</strong> {selectedBeneficiary.nationalId || 'N/A'}
            </p>
            <p>
              <strong>Family Size:</strong> {selectedBeneficiary.familySize}
            </p>
            <p>
              <strong>District:</strong> {selectedBeneficiary.address?.district || 'N/A'}
            </p>
            <p>
              <strong>Aid Count:</strong> {selectedBeneficiary.aidCount || 0}
            </p>
            <p>
              <strong>Biometric Status:</strong> {hasFaceEnrolled ? 'Face Enrolled' : 'No Face on File'}
            </p>
          </div>

          {/* Duplicate review alert badges */}
          {isPendingReview && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start text-red-700 text-sm">
              <ShieldAlert className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Blocked from Aid:</strong> This registration has a pending duplicate review for a
                possible identity match. An NGO or administrator must review it.
              </div>
            </div>
          )}

          {isPossibleReview && (
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start text-yellow-800 text-sm">
              <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Flagged:</strong> Possible face resemblance recorded (dist:{' '}
                {selectedBeneficiary.duplicateReview?.distance}). Aid distribution permitted and will be
                logged.
              </div>
            </div>
          )}

          {/* Verification Section */}
          <div className="mt-4 pt-4 border-t space-y-3">
            <h4 className="font-medium text-gray-800">Identity Verification</h4>

            {verified ? (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between text-green-700">
                <div className="flex items-center">
                  <CheckCircle className="w-5 h-5 mr-2" />
                  <span>
                    Verified via{' '}
                    <strong>
                      {verificationMethod === 'face' ? 'Live Face Match' : 'Manual Authorization'}
                    </strong>
                    {biometricResult?.distance && ` (distance: ${biometricResult.distance})`}
                    {manualReason && ` — Reason: "${manualReason}"`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerified(false);
                    setVerificationMethod(null);
                    setBiometricResult(null);
                  }}
                  className="text-xs text-green-800 underline ml-2"
                >
                  Reset
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Camera view */}
                {showCamera ? (
                  <div className="space-y-3">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full max-w-sm mx-auto rounded-lg bg-black"
                    />
                    <div className="flex justify-center space-x-2">
                      <button
                        type="button"
                        onClick={captureAndVerify}
                        disabled={verifyingBiometric}
                        className="btn-primary text-sm"
                      >
                        {verifyingBiometric ? (
                          <Loader className="w-4 h-4 animate-spin mr-1" />
                        ) : (
                          <Camera className="w-4 h-4 mr-1" />
                        )}
                        Capture & Verify
                      </button>
                      <button type="button" onClick={stopCamera} className="btn-secondary text-sm">
                        <X className="w-4 h-4 mr-1" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {hasFaceEnrolled ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (await confirmFaceConsent()) startCamera();
                        }}
                        disabled={!isOnline || cameraLoading || verifyingBiometric || isPendingReview}
                        className="btn-primary text-sm flex items-center"
                      >
                        {cameraLoading || verifyingBiometric ? (
                          <Loader className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <Camera className="w-4 h-4 mr-2" />
                        )}
                        Verify with Face Scan
                      </button>
                    ) : null}

                    {/* Manual verification button for missing face or override */}
                    <button
                      type="button"
                      onClick={() => setShowManualInput(!showManualInput)}
                      disabled={
                        verifyingBiometric ||
                        cameraLoading ||
                        isPendingReview ||
                        (hasFaceEnrolled && user.role === 'field_worker')
                      }
                      className="btn-secondary text-sm flex items-center"
                    >
                      <FileText className="w-4 h-4 mr-2" />
                      {hasFaceEnrolled ? 'Manual Override' : 'Manual Verification (No Face on File)'}
                    </button>
                  </div>
                )}

                {/* Manual reason input box */}
                {showManualInput && (
                  <div className="p-3 bg-gray-50 border rounded-lg space-y-2">
                    <label className="text-xs font-semibold text-gray-700">
                      Reason for manual verification *
                    </label>
                    <input
                      type="text"
                      value={manualReason}
                      onChange={(e) => setManualReason(e.target.value)}
                      placeholder="e.g. Beneficiary has no face enrolled / ID verified by village leader"
                      className="input text-sm w-full"
                    />
                    <div className="flex justify-end space-x-2">
                      <button type="button" onClick={handleManualVerify} className="btn-primary text-xs">
                        Confirm Manual Verification
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowManualInput(false)}
                        className="btn-secondary text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
