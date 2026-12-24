import { cached, remember } from '../utils/fieldCache';
/**
 * Aid Distribution Page
 * 
 * Allows distributing aid to beneficiaries with:
 * - Beneficiary search/selection
 * - Biometric face verification (live camera capture)
 * - Manual override verification path with reason
 * - Item selection
 * - Distribution logging & ledger block generation
 */

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../utils/authContext';
import { beneficiaryAPI, aidAPI, logisticsAPI } from '../utils/api';
import { queueAidDistribution } from '../utils/indexedDB';
import SyncButton from '../components/syncButton';
import {
  Search, User, Package, CheckCircle, AlertCircle,
  Plus, Minus, Camera, Loader, Send, X, ShieldAlert, FileText
} from 'lucide-react';

const AidDistribution = () => {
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
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  // Load resources on mount
  useEffect(() => {
    if (!isOnline) {
      setResources(cached('stock'));
      return;
    }
    loadResources();
    beneficiaryAPI.getAll({ status: 'active', limit: 500 })
      .then(({ data }) => remember('families', data.beneficiaries))
      .catch(() => setError('Could not refresh offline search.'));
  }, [isOnline]);
  
  const loadResources = async () => {
    try {
      const response = await logisticsAPI.getResources({ status: 'usable', limit: 500 });
      const stock = response.data.resources.filter(r => (r.availableQuantity > 0 || r.reservations?.length) && !r.isExpired && !['expired','damaged'].includes(r.condition));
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
        const rows = cached('families').filter(b => b.name.toLowerCase().includes(searchQuery.trim().toLowerCase()));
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
      videoRef.current.play().catch(err => {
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
        stream.getTracks().forEach(track => track.stop());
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
      streamRef.current.getTracks().forEach(track => track.stop());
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
        setError(`Biometric verification failed: Face does not match registered beneficiary (distance: ${response.data.distance})`);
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
  
  const availableFor = stock => stock.availableQuantity +
    (stock.reservations?.find(r => r.beneficiary === selectedBeneficiary?._id)?.quantity || 0);

  // Add item
  const addItem = (resource) => {
    const existing = selectedItems.find(i => i.resourceId === resource._id);
    if ((existing?.quantity || 0) >= availableFor(resource)) return setError('Insufficient available stock');
    if (existing) {
      setSelectedItems(prev => prev.map(i => 
        i.resourceId === resource._id 
          ? { ...i, quantity: i.quantity + 1 }
          : i
      ));
    } else {
      setSelectedItems(prev => [...prev, {
        resourceId: resource._id,
        itemType: resource.type,
        itemName: resource.name,
        quantity: 1,
        unit: resource.unit,
        estimatedValue: resource.unitValue
      }]);
    }
  };
  
  // Update item quantity
  const updateQuantity = (resourceId, delta) => {
    const stock = resources.find(r => r._id === resourceId);
    if (delta > 0 && (!stock || selectedItems.find(i => i.resourceId === resourceId).quantity + delta > availableFor(stock))) return setError('Insufficient available stock');
    setSelectedItems(prev => prev.map(item => {
      if (item.resourceId === resourceId) {
        const newQty = Math.max(0, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }).filter(item => item.quantity > 0));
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
  
  const hasFaceEnrolled = selectedBeneficiary?.biometric?.faceEmbedding?.length === 128 || 
                          selectedBeneficiary?.faceStatus === 'enrolled' ||
                          selectedBeneficiary?.biometric?.faceImagePath;

  const isPendingReview = selectedBeneficiary?.duplicateReview?.status === 'pending';
  const isPossibleReview = selectedBeneficiary?.duplicateReview?.status === 'possible';

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Aid Distribution</h1>
          <p className="text-gray-600">Distribute aid with biometric face verification</p>
        </div>
        <SyncButton onSyncComplete={loadResources} />
        {!isOnline && <p>Offline lookup covers up to 500 recently loaded households for 24 hours. Stock and eligibility require confirmation. Face verification requires connectivity.</p>}
      </div>
      
      {/* Messages */}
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
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Beneficiary Selection & Verification */}
        <div className="space-y-6">
          {/* Search */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Find Beneficiary</h3>
            <div className="flex space-x-2">
              <input
                type="text"
                value={searchQuery}
                disabled={searching}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchResults([]); }}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search by name or ID..."
                className="input flex-1"
              />
              <button aria-label="Search beneficiaries" onClick={handleSearch} disabled={searching} className="btn-primary">
                {searching ? <Loader className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
            
            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="mt-4 space-y-2 max-h-60 overflow-y-auto">
                {searchResults.map(b => (
                  <button
                    type="button"
                    disabled={submitting || verifyingBiometric || cameraLoading}
                    key={b._id}
                    onClick={() => selectBeneficiary(b)}
                    className="w-full text-left p-3 border rounded-lg cursor-pointer hover:bg-gray-50 flex items-center justify-between disabled:opacity-50"
                  >
                    <div>
                      <div className="font-medium flex items-center">
                        {b.name}
                        {b.duplicateReview?.status === 'pending' && (
                          <span className="ml-2 px-2 py-0.5 text-xs rounded bg-red-100 text-red-700">Pending Review</span>
                        )}
                        {b.duplicateReview?.status === 'possible' && (
                          <span className="ml-2 px-2 py-0.5 text-xs rounded bg-yellow-100 text-yellow-700">Possible Match</span>
                        )}
                      </div>
                      <div className="text-sm text-gray-500">{b.nationalId || 'No ID'} • {b.address?.district}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          
          {/* Selected Beneficiary */}
          {selectedBeneficiary && (
            <div className="card space-y-4">
              <h3 className="text-lg font-semibold flex items-center">
                <User className="w-5 h-5 mr-2 text-primary-600" />
                Selected Beneficiary
              </h3>
              
              <div className="space-y-1 text-sm">
                <label>Tracking ID for dispatched aid (optional for walk-ins)
                  <input className="input w-full" value={trackingId} onChange={e => setTrackingId(e.target.value)} />
                </label>
                <p><strong>Name:</strong> {selectedBeneficiary.name}</p>
                <p><strong>ID:</strong> {selectedBeneficiary.nationalId || 'N/A'}</p>
                <p><strong>Family Size:</strong> {selectedBeneficiary.familySize}</p>
                <p><strong>District:</strong> {selectedBeneficiary.address?.district || 'N/A'}</p>
                <p><strong>Aid Count:</strong> {selectedBeneficiary.aidCount || 0}</p>
                <p><strong>Biometric Status:</strong> {hasFaceEnrolled ? 'Face Enrolled' : 'No Face on File'}</p>
              </div>

              {/* Duplicate review alert badges */}
              {isPendingReview && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start text-red-700 text-sm">
                  <ShieldAlert className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong>Blocked from Aid:</strong> This registration has a pending duplicate review for a possible identity match. An NGO or administrator must review it.
                  </div>
                </div>
              )}

              {isPossibleReview && (
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start text-yellow-800 text-sm">
                  <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong>Flagged:</strong> Possible face resemblance recorded (dist: {selectedBeneficiary.duplicateReview?.distance}). Aid distribution permitted and will be logged.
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
                        Verified via <strong>{verificationMethod === 'face' ? 'Live Face Match' : 'Manual Authorization'}</strong>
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
                        <video ref={videoRef} autoPlay playsInline muted className="w-full max-w-sm mx-auto rounded-lg bg-black" />
                        <div className="flex justify-center space-x-2">
                          <button
                            type="button"
                            onClick={captureAndVerify}
                            disabled={verifyingBiometric}
                            className="btn-primary text-sm"
                          >
                            {verifyingBiometric ? <Loader className="w-4 h-4 animate-spin mr-1" /> : <Camera className="w-4 h-4 mr-1" />}
                            Capture & Verify
                          </button>
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="btn-secondary text-sm"
                          >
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
                            onClick={startCamera}
                            disabled={!isOnline || cameraLoading || verifyingBiometric || isPendingReview}
                            className="btn-primary text-sm flex items-center"
                          >
                            {cameraLoading || verifyingBiometric ? <Loader className="w-4 h-4 animate-spin mr-2" /> : <Camera className="w-4 h-4 mr-2" />}
                            Verify with Face Scan
                          </button>
                        ) : null}

                        {/* Manual verification button for missing face or override */}
                        <button
                          type="button"
                          onClick={() => setShowManualInput(!showManualInput)}
                          disabled={verifyingBiometric || cameraLoading || isPendingReview || (hasFaceEnrolled && user.role === 'field_worker')}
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
                        <label className="text-xs font-semibold text-gray-700">Reason for manual verification *</label>
                        <input
                          type="text"
                          value={manualReason}
                          onChange={(e) => setManualReason(e.target.value)}
                          placeholder="e.g. Beneficiary has no face enrolled / ID verified by village leader"
                          className="input text-sm w-full"
                        />
                        <div className="flex justify-end space-x-2">
                          <button
                            type="button"
                            onClick={handleManualVerify}
                            className="btn-primary text-xs"
                          >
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
        </div>
        
        {/* Right: Item Selection */}
        <div className="space-y-6">
          {/* Available Resources */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4 flex items-center">
              <Package className="w-5 h-5 mr-2 text-primary-600" />
              Available Resources
            </h3>
            
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {resources.map(resource => (
                <div
                  key={resource._id}
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div>
                    <div className="font-medium">{resource.name}</div>
                    <div className="text-sm text-gray-500">
                      {availableFor(resource)} {resource.unit} available
                    </div>
                  </div>
                  <button
                    onClick={() => addItem(resource)}
                    disabled={!selectedBeneficiary || isPendingReview || availableFor(resource) < 1}
                    className="btn-primary text-sm"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          
          {/* Selected Items */}
          <div className="card">
            <h3 className="text-lg font-semibold mb-4">Selected Items</h3>
            
            {selectedItems.length === 0 ? (
              <p className="text-gray-500">No items selected</p>
            ) : (
              <div className="space-y-2">
                {selectedItems.map(item => (
                  <div
                    key={item.resourceId}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <div className="font-medium">{item.itemName}</div>
                      <div className="text-sm text-gray-500">
                        ${(item.estimatedValue * item.quantity).toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => updateQuantity(item.resourceId, -1)}
                        className="p-1 hover:bg-gray-200 rounded"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.resourceId, 1)}
                        className="p-1 hover:bg-gray-200 rounded"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {/* Submit */}
            {selectedItems.length > 0 && selectedBeneficiary && (
              <button
                onClick={handleSubmit}
                disabled={submitting || !verified || isPendingReview}
                className="btn-success w-full mt-4"
              >
                {submitting ? (
                  <Loader className="w-5 h-5 animate-spin mr-2" />
                ) : (
                  <Send className="w-5 h-5 mr-2" />
                )}
                {submitting ? 'Processing...' : 'Distribute Aid'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AidDistribution;
