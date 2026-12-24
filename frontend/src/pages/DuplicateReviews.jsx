import React, { useCallback, useState, useEffect } from 'react';
import { useAuth } from '../utils/authContext';
import {
  Users, AlertCircle, CheckCircle, Clock, ShieldAlert,
  ChevronRight, ArrowLeft, Check, X, Loader, ExternalLink
} from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const DuplicateReviews = () => {
  const { token } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Selected case for side-by-side view
  const [selectedReview, setSelectedReview] = useState(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [confirmDecision, setConfirmDecision] = useState(null); // 'cleared' | 'duplicate'
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(`${API_URL}/beneficiaries/reviews`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setReviews(response.data.reviews || []);
    } catch (err) {
      console.error('Error fetching duplicate reviews:', err);
      setError(err.response?.data?.message || 'Failed to load duplicate reviews');
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => { loadReviews(); }, [loadReviews]);


  const handleOpenReview = (rev) => {
    setSelectedReview(rev);
    setDecisionNote('');
    setConfirmDecision(null);
    setActionSuccess(null);
  };

  const handleResolve = async (decision) => {
    if (!decisionNote.trim() || decisionNote.trim().length < 10) {
      setError('A review note of at least 10 characters is required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setActionSuccess(null);

    try {
      await axios.put(
        `${API_URL}/beneficiaries/${selectedReview._id}/review`,
        {
          decision,
          note: decisionNote.trim()
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setActionSuccess(`Review successfully resolved as "${decision}".`);
      setSelectedReview(null);
      setConfirmDecision(null);
      setDecisionNote('');
      loadReviews();
    } catch (err) {
      console.error('Error resolving review:', err);
      setError(err.response?.data?.message || 'Failed to resolve duplicate review');
    } finally {
      setSubmitting(false);
    }
  };

  const getImageUrl = (imagePath) => {
    if (!imagePath) return null;
    if (imagePath.startsWith('data:') || imagePath.startsWith('http')) return imagePath;
    // Map relative uploads path to backend base url
    const backendBase = API_URL.replace('/api', '');
    const cleanPath = imagePath.replace(/\\/g, '/');
    return `${backendBase}/${cleanPath.startsWith('/') ? cleanPath.substring(1) : cleanPath}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="w-7 h-7 text-yellow-600" />
            Duplicate Reviews
          </h1>
          <p className="text-gray-600 text-sm mt-1">
            Review biometric and identity similarity alerts flagged during beneficiary registration
          </p>
        </div>
        <button
          onClick={loadReviews}
          disabled={loading}
          className="mt-3 md:mt-0 btn-secondary text-sm self-start md:self-auto"
        >
          {loading ? 'Refreshing...' : 'Refresh Queue'}
        </button>
      </div>

      {/* Global Alerts */}
      {actionSuccess && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-700 flex items-center">
          <CheckCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center">
          <AlertCircle className="w-5 h-5 mr-2 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Side-by-side Review View */}
      {selectedReview ? (
        <div className="card space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <button
              onClick={() => {
                setSelectedReview(null);
                setConfirmDecision(null);
              }}
              className="flex items-center text-sm font-medium text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back to queue
            </button>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold uppercase ${
                selectedReview.status === 'pending'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-yellow-100 text-yellow-800'
              }`}
            >
              {selectedReview.status === 'pending' ? 'Pending Review (Aid Blocked)' : 'Possible Match (Flagged)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Person 1: Flagged Candidate */}
            <div className="border border-blue-200 bg-blue-50/30 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-blue-100 pb-3">
                <h3 className="font-semibold text-blue-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600" />
                  Newly Registered Beneficiary
                </h3>
                <span className="text-xs bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full font-medium">Candidate</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                <div className="w-36 h-36 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center border">
                  {selectedReview.faceImagePath ? (
                    <img
                      src={getImageUrl(selectedReview.faceImagePath)}
                      alt={selectedReview.name}
                      className="w-full h-full object-cover"
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : (
                    <span className="text-xs text-gray-500">No Photo</span>
                  )}
                </div>
                <div className="space-y-1.5 text-sm text-gray-700 flex-1">
                  <p><span className="font-semibold text-gray-900">Name:</span> {selectedReview.name}</p>
                  <p><span className="font-semibold text-gray-900">National ID:</span> {selectedReview.nationalId || 'N/A'}</p>
                  <p><span className="font-semibold text-gray-900">Phone:</span> {selectedReview.phone || 'N/A'}</p>
                  <p><span className="font-semibold text-gray-900">District:</span> {selectedReview.address?.district || 'N/A'}</p>
                  <p><span className="font-semibold text-gray-900">Flagged At:</span> {selectedReview.flaggedAt ? new Date(selectedReview.flaggedAt).toLocaleString() : 'N/A'}</p>
                  <p className="text-xs text-gray-500">ID: {selectedReview._id}</p>
                </div>
              </div>
            </div>

            {/* Person 2: Existing Matched Beneficiary */}
            <div className="border border-purple-200 bg-purple-50/30 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-purple-100 pb-3">
                <h3 className="font-semibold text-purple-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-purple-600" />
                  Existing Registered Beneficiary
                </h3>
                <span className="text-xs bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full font-medium">Matched Record</span>
              </div>

              {selectedReview.matchedBeneficiary ? (
                <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                  <div className="w-36 h-36 bg-gray-200 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center border">
                    {selectedReview.matchedBeneficiary.faceImagePath ? (
                      <img
                        src={getImageUrl(selectedReview.matchedBeneficiary.faceImagePath)}
                        alt={selectedReview.matchedBeneficiary.name}
                        className="w-full h-full object-cover"
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    ) : (
                      <span className="text-xs text-gray-500">No Photo</span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm text-gray-700 flex-1">
                    <p><span className="font-semibold text-gray-900">Name:</span> {selectedReview.matchedBeneficiary.name}</p>
                    <p><span className="font-semibold text-gray-900">National ID:</span> {selectedReview.matchedBeneficiary.nationalId || 'N/A'}</p>
                    <p><span className="font-semibold text-gray-900">Phone:</span> {selectedReview.matchedBeneficiary.phone || 'N/A'}</p>
                    <p><span className="font-semibold text-gray-900">District:</span> {selectedReview.matchedBeneficiary.district || 'N/A'}</p>
                    <p><span className="font-semibold text-gray-900">Match Distance:</span> <strong className="text-purple-700">{selectedReview.distance !== undefined ? selectedReview.distance : 'N/A'}</strong></p>
                    <p className="text-xs text-gray-500">ID: {selectedReview.matchedBeneficiary._id}</p>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-500 italic p-4 text-center">
                  Matched beneficiary details not found or removed.
                </div>
              )}
            </div>
          </div>

          {/* Action / Resolution Box */}
          <div className="p-5 bg-gray-50 border rounded-xl space-y-4">
            <h4 className="font-semibold text-gray-900 text-base">Resolution Decision</h4>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Resolution Note * <span className="text-xs text-gray-500">(minimum 10 characters required)</span>
              </label>
              <textarea
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Enter detailed audit reason (e.g., 'Distinct physical facial features and verified different national identity numbers.')..."
                rows={3}
                className="input w-full text-sm"
              />
              <div className="text-xs text-right mt-1 text-gray-500">
                {decisionNote.trim().length}/10 characters minimum
              </div>
            </div>

            {/* Confirmation state or decision buttons */}
            {confirmDecision ? (
              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg space-y-3">
                <p className="text-sm font-medium text-yellow-900">
                  Are you sure you want to resolve this case as <strong className="uppercase">{confirmDecision}</strong>?
                  {confirmDecision === 'duplicate' && ' This will PERMANENTLY block aid for this beneficiary.'}
                  {confirmDecision === 'cleared' && ' This will unblock aid distribution for this beneficiary.'}
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => handleResolve(confirmDecision)}
                    disabled={submitting || decisionNote.trim().length < 10}
                    className={`btn text-sm px-4 py-2 font-medium text-white rounded-lg flex items-center gap-1.5 ${
                      confirmDecision === 'cleared' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {submitting ? <Loader className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Confirm {confirmDecision === 'cleared' ? 'Clear' : 'Duplicate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDecision(null)}
                    disabled={submitting}
                    className="btn-secondary text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDecision('cleared')}
                  disabled={decisionNote.trim().length < 10}
                  className="px-4 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Different people - clear
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDecision('duplicate')}
                  disabled={decisionNote.trim().length < 10}
                  className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white rounded-lg text-sm font-medium transition flex items-center gap-2"
                >
                  <X className="w-4 h-4" />
                  Same person - confirm duplicate
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Queue Table */
        <div className="card overflow-hidden">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-gray-500">
              <Loader className="w-8 h-8 animate-spin mb-2 text-primary-600" />
              <span>Loading duplicate review queue...</span>
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-12 text-center text-gray-500 space-y-2">
              <CheckCircle className="w-10 h-10 text-green-500 mx-auto" />
              <h3 className="text-base font-semibold text-gray-800">Queue is Clear</h3>
              <p className="text-sm">There are no pending or possible duplicate reviews at this time.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Candidate</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Matched Beneficiary</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Distance</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Status</th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {reviews.map((rev) => (
                    <tr key={rev._id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-gray-900">{rev.name}</div>
                        <div className="text-xs text-gray-500">{rev.phone || 'No Phone'} • {rev.address?.district || 'No District'}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-gray-900">{rev.matchedBeneficiary?.name || 'Unknown'}</div>
                        <div className="text-xs text-gray-500">{rev.matchedBeneficiary?.phone || 'No Phone'} • {rev.matchedBeneficiary?.district || 'No District'}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-800">
                          {rev.distance !== undefined ? rev.distance : 'N/A'}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                            rev.status === 'pending'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {rev.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <button
                          onClick={() => handleOpenReview(rev)}
                          className="btn-primary text-xs px-3 py-1.5 inline-flex items-center gap-1"
                        >
                          Review Case
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DuplicateReviews;
