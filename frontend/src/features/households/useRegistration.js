import { useWatch } from 'react-hook-form';
import { queueBeneficiary } from '@/offline/indexedDB';
import { beneficiaryAPI } from '@/services/api';
import { useAuth } from '@/app/providers/authContext';
import { useState } from 'react';
import { useRegistrationCamera } from './useRegistrationCamera';
import { useRegistrationLocation } from './useRegistrationLocation';
import { useHouseholdForm } from '@/components/forms/useHouseholdForm';
const defaultValues = {
  name: '',
  age: '',
  gender: 'prefer_not_to_say',
  phone: '',
  idType: 'aadhaar',
  idNumber: '',
  familySize: '',
  needs: [],
  faceImage: '',
  location: {
    village: '',
    district: '',
    state: '',
    region: '',
    coordinates: { lat: null, lng: null }
  }
};
export function useRegistration() {
  const { isOnline } = useAuth();
  const { register, reset, submit, setValue, control, submitting } = useHouseholdForm(defaultValues);
  const {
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
    clearPhoto
  } = useRegistrationCamera();
  const { gpsLoading, gpsError, getLocation } = useRegistrationLocation(setValue);
  const selectedNeeds = useWatch({ control, name: 'needs' });
  const coordinates = useWatch({ control, name: 'location.coordinates' });
  const handleNeedsChange = (need) =>
    setValue(
      'needs',
      selectedNeeds.includes(need) ? selectedNeeds.filter((n) => n !== need) : [...selectedNeeds, need]
    );
  const [submitMessage, setSubmitMessage] = useState({ type: '', text: '', needsReview: false });
  const needsOptions = [
    'Food',
    'Water',
    'Shelter',
    'Medical',
    'Clothing',
    'Sanitation',
    'Baby Supplies',
    'Elderly Care'
  ];

  const handleSubmit = submit(
    async (formData) => {
      setSubmitMessage({ type: '', text: '' });
      try {
        const needsMap = {
          Food: 'food',
          Water: 'water',
          Shelter: 'shelter',
          Medical: 'medicine',
          Clothing: 'clothing',
          Sanitation: 'hygiene',
          'Baby Supplies': 'other',
          'Elderly Care': 'other'
        };
        const { village, district, region, coordinates } = formData.location;
        const payload = {
          offlineId: crypto.randomUUID(),
          name: formData.name.trim(),
          age: formData.age === '' ? undefined : Number(formData.age),
          gender: formData.gender,
          phone: formData.phone.trim(),
          nationalId: formData.idNumber.trim(),
          familySize: Number(formData.familySize || 1),
          address: { village, district, region },
          latitude: coordinates.lat,
          longitude: coordinates.lng,
          biometric: capturedImage ? { faceImageData: capturedImage } : undefined,
          needs: formData.needs.map((label) => ({ type: needsMap[label], description: label, quantity: 1 }))
        };

        let queued = !isOnline;
        let needsReview = false;
        if (isOnline) {
          try {
            const response = await beneficiaryAPI.register(payload);
            needsReview = Boolean(response.data.needsReview);
          } catch (error) {
            if (!error.offline) throw error;
            queued = true;
          }
        }
        if (queued) await queueBeneficiary(payload);
        setSubmitMessage({
          type: 'success',
          needsReview,
          text: queued ? 'Saved on this device. Pending server validation.' : 'Beneficiary registered'
        });
        resetForm();
      } catch (err) {
        setSubmitMessage({ type: 'error', text: err.response?.data?.message || err.message });
      }
    },
    () => setSubmitMessage({ type: 'error', text: 'Enter a name and valid household details.' })
  );
  function resetForm() {
    reset();
    clearPhoto();
    stopCamera();
  }

  return {
    isOnline,
    submitting,
    openingCamera,
    gpsLoading,
    submitMessage,
    handleSubmit,
    registrationCamera: {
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
    },
    locationFields: { register, submitting, gpsLoading, gpsError, getLocation, coordinates },
    personalFields: { register },
    needsPicker: { selectedNeeds, handleNeedsChange, needsOptions }
  };
}
