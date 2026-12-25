import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { beneficiaryAPI } from '@/services/api';
import { queueBeneficiary, getSyncQueueStatus } from '@/offline/indexedDB';
import { useFieldArray } from 'react-hook-form';
import { useHouseholdForm } from '@/components/forms/useHouseholdForm';
const defaultValues = {
  name: '',
  age: '',
  gender: 'prefer_not_to_say',
  nationalId: '',
  phone: '',
  familySize: 1,
  dependents: 0,
  village: '',
  district: '',
  region: '',
  needs: [],
  notes: ''
};
export function useFieldAssessment() {
  const { isOnline } = useAuth();
  const { register, reset, submit, control, submitting } = useHouseholdForm(defaultValues);
  const { fields, append, remove: removeNeed } = useFieldArray({ control, name: 'needs' });
  const addNeed = () => append({ type: 'food', priority: 'medium', quantity: 1, description: '' });
  // Location state
  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Face capture state
  const [faceImage, setFaceImage] = useState(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Queue state

  const [syncStatus, setSyncStatus] = useState(null);

  // UI state
  const [success, setSuccess] = useState(false);
  const [needsReviewNotice, setNeedsReviewNotice] = useState(false);
  const [error, setError] = useState(null);

  // Need types
  const needTypes = ['food', 'water', 'shelter', 'medicine', 'clothing', 'hygiene'];
  const priorities = ['critical', 'high', 'medium', 'low'];

  // Load queued records on mount
  useEffect(() => {
    loadQueuedRecords();
  }, []);

  const loadQueuedRecords = async () => {
    try {
      const status = await getSyncQueueStatus();
      setSyncStatus(status);
    } catch (err) {
      console.error('Error loading queue:', err);
    }
  };

  // Get current location
  const getLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser');
      return;
    }

    setLocationLoading(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        });
        setLocationLoading(false);
      },
      (error) => {
        setLocationError(error.message);
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Camera functions
  useEffect(() => {
    if (!showCamera) return;
    let active = true;
    async function openCamera() {
      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch {
        if (active) {
          setError('Unable to open camera. Check camera permissions and try again.');
          setShowCamera(false);
        }
      } finally {
        if (active) setCameraLoading(false);
      }
    }
    openCamera();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [showCamera]);

  const capturePhoto = () => {
    if (!videoRef.current?.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0);

    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    setFaceImage(imageData);
    stopCamera();
  };

  const stopCamera = () => setShowCamera(false);

  const handleSubmit = submit(
    async (formData) => {
      setError(null);
      setSuccess(false);
      setNeedsReviewNotice(false);

      let beneficiaryData;
      try {
        // Prepare beneficiary data
        beneficiaryData = {
          offlineId: crypto.randomUUID(),
          ...formData,
          age: formData.age === '' ? undefined : Number(formData.age),
          familySize: parseInt(formData.familySize) || 1,
          dependents: parseInt(formData.dependents) || 0,
          address: {
            village: formData.village,
            district: formData.district,
            region: formData.region
          },
          latitude: location?.latitude,
          longitude: location?.longitude,
          biometric: faceImage ? { faceImageData: faceImage } : undefined
        };

        // Remove address fields from root
        delete beneficiaryData.village;
        delete beneficiaryData.district;
        delete beneficiaryData.region;

        if (isOnline) {
          // Online: Submit directly to server
          const response = await beneficiaryAPI.register(beneficiaryData);

          if (response.data.success) {
            setSuccess('Beneficiary registered successfully!');
            if (response.data.needsReview) {
              setNeedsReviewNotice(true);
            }
            resetForm();
          } else {
            setError(response.data.message || 'Failed to register');
          }
        } else {
          // Offline: Save to IndexedDB queue
          await queueBeneficiary(beneficiaryData);
          setSuccess('Beneficiary queued for sync on this device.');
          resetForm();
          await loadQueuedRecords();
        }
      } catch (err) {
        console.error('Submit error:', err);

        // If network error, queue offline
        if (isOnline && err.offline) {
          try {
            await queueBeneficiary(beneficiaryData);
            setSuccess('Beneficiary queued for sync on this device.');
            resetForm();
            await loadQueuedRecords();
          } catch {
            setError('Failed to save offline');
          }
        } else {
          setError(err.response?.data?.message || err.message || 'Failed to register');
        }
      }
    },
    () => setError('Enter a name and valid household details.')
  );
  function resetForm() {
    reset();
    setFaceImage(null);
    stopCamera();
    setLocation(null);
  }

  return {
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
    assessmentDetails: { register },
    assessmentLocation: { register, submitting, location, locationLoading, locationError, getLocation },
    assessmentCamera: {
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
    },
    assessmentNeeds: { register, fields, removeNeed, addNeed, needTypes, priorities }
  };
}
