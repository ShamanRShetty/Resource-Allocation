import { useState, useRef, useEffect } from 'react';
export function useRegistrationCamera() {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const [openingCamera, setOpeningCamera] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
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
        stream.getTracks().forEach((track) => track.stop());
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
      cameraStream.getTracks().forEach((track) => track.stop());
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

    // Stop the camera after capture
    stopCamera();

    console.log('Photo captured successfully');
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    startCamera();
  };

  return {
    cameraActive,
    cameraError,
    capturedImage,
    openingCamera,
    videoRef,
    canvasRef,
    startCamera,
    stopCamera,
    capturePhoto,
    retakePhoto,
    clearPhoto: () => setCapturedImage(null)
  };
}
