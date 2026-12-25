import { useState, useEffect } from 'react';
import { donorAPI } from '@/services/api';

export function useDonorPortal() {
  const [message, setMessage] = useState('');

  const [loadError, setLoadError] = useState(false);
  const [stats, setStats] = useState(null);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verifyHash, setVerifyHash] = useState('');
  const [verificationResult, setVerificationResult] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [copiedHash, setCopiedHash] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data } = await donorAPI.getStats();
      setVerificationResult(null);
      setLoadError(false);
      setStats(data);
      setLedgerEntries(
        data.recentAidDistributions
          .filter((d) => d.ledgerEntry)
          .map((d) => ({
            ...d.ledgerEntry,
            description: d.items.map((i) => i.quantity + ' ' + i.itemName).join(', ')
          }))
      );
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const verifyTransaction = async (hashToVerify) => {
    const hash = (hashToVerify || verifyHash).trim();
    if (verifying || !hash) return;

    setVerifying(true);
    setVerificationResult(null);

    try {
      // First try to verify via donor API
      const response = await donorAPI.verifyTransaction(hash);
      setVerificationResult(response.data);
    } catch (error) {
      setVerificationResult({
        verified: false,
        error:
          error.response?.status === 404
            ? 'Transaction not found. Check the hash and try again.'
            : 'Verification unavailable. Please retry.'
      });
    } finally {
      setVerifying(false);
    }
  };

  const copyToClipboard = async (hash) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      setTimeout(() => setCopiedHash(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const formatHash = (hash) => {
    if (!hash || hash.length < 16) return hash || 'N/A';
    return `${hash.substring(0, 8)}...${hash.substring(hash.length - 8)}`;
  };

  return {
    message,
    setMessage,
    loadError,
    stats,
    ledgerEntries,
    loading,
    verifyHash,
    setVerifyHash,
    verificationResult,
    setVerificationResult,
    verifying,
    copiedHash,
    loadData,
    verifyTransaction,
    copyToClipboard,
    formatHash
  };
}
