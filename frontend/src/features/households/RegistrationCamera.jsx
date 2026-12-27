import { ScanFace } from 'lucide-react';
export default function RegistrationCamera({
  submitting,
  cameraActive,
  cameraError,
  capturedImage,
  openingCamera,
  videoRef,
  canvasRef,
  startCamera,
  stopCamera,
  capturePhoto,
  retakePhoto
}) {
  return (
    <>
      {/* ==================== CAMERA SECTION (FIXED) ==================== */}
      <fieldset className="mb-8">
        <legend className="block text-base font-medium text-[var(--ink)] mb-3">Face photo capture</legend>

        <div className="bg-[var(--surface-muted)] border border-[var(--line)] rounded-xl p-4">
          {/* Camera Error Message */}
          {cameraError && (
            <div
              role="alert"
              className="mb-4 p-3 bg-red-50 text-red-900 border border-red-200 rounded-lg text-sm"
            >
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
              className={`w-full rounded-lg bg-[#0F2744] ${capturedImage ? 'hidden' : ''}`}
              style={{ maxHeight: '400px', objectFit: 'cover' }}
            />

            {!capturedImage && !cameraActive && (
              <div className="camera-idle">
                <ScanFace size={36} />
                <span>{openingCamera ? 'Opening camera…' : 'Camera off'}</span>
              </div>
            )}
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
                <button type="button" onClick={capturePhoto} className="btn-primary min-h-[44px] px-5">
                  Capture photo
                </button>
                <button type="button" onClick={stopCamera} className="btn-secondary min-h-[44px] px-5">
                  Cancel
                </button>
              </>
            )}

            {capturedImage && (
              <button type="button" onClick={retakePhoto} className="btn-secondary min-h-[44px] px-5">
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
    </>
  );
}
