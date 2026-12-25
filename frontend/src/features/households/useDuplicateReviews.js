import { useCallback, useState, useEffect } from 'react';
import { beneficiaryAPI } from '@/services/api';

export function useDuplicateReviews() {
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
      const response = await beneficiaryAPI.reviews();
      setReviews(response.data.reviews || []);
    } catch (err) {
      setReviews([]);
      setError(err.response?.data?.message || 'Failed to load duplicate reviews');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleOpenReview = (rev) => {
    setError(null);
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
      await beneficiaryAPI.review(selectedReview._id, {
        decision,
        note: decisionNote.trim()
      });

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

  return {
    reviews,
    loading,
    error,
    actionSuccess,
    selectedReview,
    setSelectedReview,
    decisionNote,
    setDecisionNote,
    confirmDecision,
    setConfirmDecision,
    submitting,
    loadReviews,
    handleOpenReview,
    handleResolve
  };
}
