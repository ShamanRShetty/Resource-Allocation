import { cached, remember } from '@/offline/fieldCache';
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { beneficiaryAPI, aidAPI, logisticsAPI } from '@/services/api';
import { queueAidDistribution } from '@/offline/indexedDB';
export function useDistribution() {
  const { isOnline, user } = useAuth();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Selected beneficiary
  const [selectedBeneficiary, setSelectedBeneficiary] = useState(null);
  const [trackingId, setTrackingId] = useState('');
  const [verified, setVerified] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState(null); // 'face' | 'manual'
  const [manualReason, setManualReason] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  // Camera state
  const [showCamera, setShowCamera] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [verifyingBiometric, setVerifyingBiometric] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [biometricResult, setBiometricResult] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Resources
  const [resources, setResources] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);

  // UI state
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Load resources on mount
  useEffect(() => {
    if (!isOnline) {
      setResources(cached('stock'));
      return;
    }
    loadResources();
    beneficiaryAPI
      .getAll({ status: 'active', limit: 500 })
      .then(({ data }) => remember('families', data.beneficiaries))
      .catch(() => setError('Could not refresh offline search.'));
  }, [isOnline]);

  const loadResources = async () => {
    try {
      const response = await logisticsAPI.getResources({ status: 'usable', limit: 500 });
      const stock = response.data.resources.filter(
        (r) =>
          (r.availableQuantity > 0 || r.reservations?.length) &&
          !r.isExpired &&
          !['expired', 'damaged'].includes(r.condition)
      );
      remember('stock', stock);
      setResources(stock);
    } catch {
      setError('Could not refresh inventory.');
    }
  };

  // Search beneficiaries
  const handleSearch = async () => {
    if (searching || !searchQuery.trim()) return;
    setSearchResults([]);

    setSearching(true);
    setError(null);

    try {
      if (!isOnline) {
        const rows = cached('families').filter((b) =>
          b.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
        );
        setSearchResults(rows);
        if (!rows.length) setError('No matching cached household. Refresh distribution online first.');
        return;
      }
      const response = await beneficiaryAPI.getAll({ status: 'active', search: searchQuery, limit: 10 });
      setSearchResults(response.data.beneficiaries || []);
      if (!response.data.beneficiaries?.length) setError('No matching household found.');
    } catch {
      setError('Search failed');
    } finally {
      setSearching(false);
    }
  };

  // Select beneficiary
  const selectBeneficiary = (beneficiary) => {
    setSuccess(null);
    setError(null);
    setTrackingId('');
    setSelectedBeneficiary(beneficiary);
    setSearchResults([]);
    setSearchQuery('');
    setVerified(false);
    setVerificationMethod(null);
    setManualReason('');
    setShowManualInput(false);
    setSelectedItems([]);
    setCapturedPhoto(null);
    setBiometricResult(null);
    stopCamera();
  };

  // Attach stream to video element once it is rendered in the DOM
  useEffect(() => {
    if (showCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch((err) => {
        console.error('Play() failed:', err);
        setError('Camera loaded but cannot display preview');
      });
    }
  }, [showCamera]);

  // Camera handling
  const startCamera = async () => {
    setError(null);
    setCameraLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' }
      });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      setShowCamera(true); // triggers useEffect above to attach stream after render
    } catch (err) {
      console.error('Camera error:', err);
      setError('Unable to access camera: ' + err.message);
    } finally {
      setCameraLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
  };

  // Capture frame and verify against beneficiary stored embedding
  const captureAndVerify = async () => {
    if (!videoRef.current?.videoWidth || !selectedBeneficiary) return;

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0);
    const imageData = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedPhoto(imageData);
    stopCamera();

    // Call verification API
    setVerifyingBiometric(true);
    setError(null);
    try {
      const response = await aidAPI.verifyBiometric(selectedBeneficiary._id, imageData);
      if (response.data.verified) {
        setVerified(true);
        setVerificationMethod('face');
        setBiometricResult({
          matched: true,
          confidence: response.data.confidence,
          distance: response.data.distance
        });
      } else {
        setVerified(false);
        setVerificationMethod(null);
        setBiometricResult({
          matched: false,
          confidence: response.data.confidence,
          distance: response.data.distance
        });
        setError(
          `Biometric verification failed: Face does not match registered beneficiary (distance: ${response.data.distance})`
        );
      }
    } catch (err) {
      setVerified(false);
      setVerificationMethod(null);
      setError(err.response?.data?.message || err.message || 'Face verification failed');
    } finally {
      setVerifyingBiometric(false);
    }
  };

  // Manual verification
  const handleManualVerify = () => {
    if (!manualReason.trim()) {
      setError('Please provide a short reason for manual verification.');
      return;
    }
    setVerified(true);
    setVerificationMethod('manual');
    setShowManualInput(false);
    setError(null);
  };

  const availableFor = (stock) =>
    stock.availableQuantity +
    (stock.reservations?.find((r) => r.beneficiary === selectedBeneficiary?._id)?.quantity || 0);

  // Add item
  const addItem = (resource) => {
    const existing = selectedItems.find((i) => i.resourceId === resource._id);
    if ((existing?.quantity || 0) >= availableFor(resource)) return setError('Insufficient available stock');
    if (existing) {
      setSelectedItems((prev) =>
        prev.map((i) => (i.resourceId === resource._id ? { ...i, quantity: i.quantity + 1 } : i))
      );
    } else {
      setSelectedItems((prev) => [
        ...prev,
        {
          resourceId: resource._id,
          itemType: resource.type,
          itemName: resource.name,
          quantity: 1,
          unit: resource.unit,
          estimatedValue: resource.unitValue
        }
      ]);
    }
  };

  // Update item quantity
  const updateQuantity = (resourceId, delta) => {
    const stock = resources.find((r) => r._id === resourceId);
    if (
      delta > 0 &&
      (!stock ||
        selectedItems.find((i) => i.resourceId === resourceId).quantity + delta > availableFor(stock))
    )
      return setError('Insufficient available stock');
    setSelectedItems((prev) =>
      prev
        .map((item) => {
          if (item.resourceId === resourceId) {
            const newQty = Math.max(0, item.quantity + delta);
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  // Submit distribution
  const handleSubmit = async () => {
    if (!selectedBeneficiary || selectedItems.length === 0) return;

    if (!verified) {
      setError('Beneficiary identity must be verified before distributing aid.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const distributionData = {
        offlineId: crypto.randomUUID(),
        beneficiaryId: selectedBeneficiary._id,
        items: selectedItems,
        verificationMethod: verificationMethod || 'manual',
        biometricData: verificationMethod === 'face' ? capturedPhoto : undefined,
        trackingId: trackingId.trim() || undefined,
        distributionSite: 'Field Distribution',
        notes: verificationMethod === 'manual' ? manualReason : ''
      };

      let queued = !isOnline;
      if (isOnline) {
        try {
          const response = await aidAPI.distribute(distributionData);
          setSuccess('Distribution confirmed · ' + response.data.ledgerHash.slice(0, 16));
          await loadResources();
        } catch (error) {
          if (!error.offline) throw error;
          queued = true;
        }
      }
      if (queued) {
        await queueAidDistribution(distributionData);
        setSuccess('Pending server validation. Do not issue aid again until reconciled.');
      }

      // Reset
      setSelectedBeneficiary(null);
      setSelectedItems([]);
      setVerified(false);
      setVerificationMethod(null);
      setManualReason('');
      setCapturedPhoto(null);
      setBiometricResult(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Distribution failed');
    } finally {
      setSubmitting(false);
    }
  };

  const hasFaceEnrolled =
    selectedBeneficiary?.biometric?.faceEmbedding?.length === 128 ||
    selectedBeneficiary?.faceStatus === 'enrolled' ||
    selectedBeneficiary?.biometric?.faceImagePath;

  const isPendingReview = selectedBeneficiary?.duplicateReview?.status === 'pending';
  const isPossibleReview = selectedBeneficiary?.duplicateReview?.status === 'possible';

  return {
    isOnline,
    success,
    error,
    loadResources,
    recipientSearch: {
      searchQuery,
      setSearchQuery,
      searchResults,
      setSearchResults,
      searching,
      cameraLoading,
      verifyingBiometric,
      submitting,
      handleSearch,
      selectBeneficiary
    },
    recipientVerification: {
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
    },
    stockSelection: {
      selectedBeneficiary,
      verified,
      resources,
      selectedItems,
      submitting,
      availableFor,
      addItem,
      updateQuantity,
      handleSubmit,
      isPendingReview
    }
  };
}
