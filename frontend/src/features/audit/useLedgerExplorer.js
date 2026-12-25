import { useCallback, useState, useEffect } from 'react';
import { ledgerAPI } from '@/services/api';

export function useLedgerExplorer() {
  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const [expandedEntry, setExpandedEntry] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [entriesRes, statsRes] = await Promise.all([
        ledgerAPI.getAll({ page, limit: 20 }),
        ledgerAPI.getStats()
      ]);
      setVerificationResult(null);
      setLoadError(false);
      setEntries(entriesRes.data.entries || []);
      setTotalPages(entriesRes.data.pages || 1);
      setStats(statsRes.data.stats);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => {
    loadData();
  }, [loadData]);

  const verifyChain = async () => {
    setVerifying(true);
    setVerificationResult(null);
    try {
      const response = await ledgerAPI.verifyChain();
      setVerificationResult(response.data);
    } catch {
      setVerificationResult({
        valid: null,
        message: 'Could not reach the verification service. Please retry.'
      });
    } finally {
      setVerifying(false);
    }
  };

  const toggleExpand = (blockNumber) => {
    setExpandedEntry(expandedEntry === blockNumber ? null : blockNumber);
  };

  return {
    entries,
    stats,
    loading,
    verifying,
    verificationResult,
    expandedEntry,
    loadError,
    page,
    setPage,
    totalPages,
    loadData,
    verifyChain,
    toggleExpand
  };
}
