import { confirmFaceConsent } from '../households/consent';
import { Camera, Trash2, X } from 'lucide-react';
export default function AssessmentCamera({
  submitting,
  faceImage,
  setFaceImage,
  cameraLoading,
  showCamera,
  setShowCamera,
  videoRef,
  setError,
  capturePhoto,
  stopCamera
}) {
  return (
    <>
      {/* Face Capture */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
          <Camera className="w-5 h-5 mr-2 text-primary-600" />
          Face Image (Biometric)
        </h3>

        {showCamera ? (
          <div className="space-y-4">
            <video ref={videoRef} autoPlay playsInline className="w-full max-w-md mx-auto rounded-lg" />
            <div className="flex justify-center space-x-4">
              <button type="button" disabled={cameraLoading} onClick={capturePhoto} className="btn-primary">
                <Camera className="w-4 h-4 mr-2" />
                Capture
              </button>
              <button type="button" onClick={stopCamera} className="btn-secondary">
                <X className="w-4 h-4 mr-2" />
                Cancel
              </button>
            </div>
          </div>
        ) : faceImage ? (
          <div className="flex items-center space-x-4">
            <img src={faceImage} alt="Captured" className="w-32 h-32 rounded-lg object-cover" />
            <button type="button" onClick={() => setFaceImage(null)} className="btn-secondary">
              <Trash2 className="w-4 h-4 mr-2" />
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              if (!(await confirmFaceConsent())) return;
              setError(null);
              setShowCamera(true);
            }}
            className="btn-secondary"
          >
            <Camera className="w-4 h-4 mr-2" />
            Open Camera
          </button>
        )}
      </div>
    </>
  );
}
