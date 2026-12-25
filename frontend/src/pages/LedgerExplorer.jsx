/**
 * Ledger Explorer Page
 * 
 * Blockchain-style ledger viewer with chain verification
 */

import React, { useCallback, useState, useEffect } from 'react';
import { ledgerAPI } from '../utils/api';
import { 
  BookOpen, CheckCircle, XCircle, RefreshCw, 
  Hash, Clock, Link2, Shield, ChevronDown, ChevronUp
} from 'lucide-react';

const LedgerExplorer = () => {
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
  useEffect(() => { loadData(); }, [loadData]);


  const verifyChain = async () => {
    setVerifying(true);
    setVerificationResult(null);
    try {
      const response = await ledgerAPI.verifyChain();
      setVerificationResult(response.data);
    } catch {
      setVerificationResult({ valid: null, message: 'Could not reach the verification service. Please retry.' });
    } finally {
      setVerifying(false);
    }
  };

  const toggleExpand = (blockNumber) => {
    setExpandedEntry(expandedEntry === blockNumber ? null : blockNumber);
  };

  const formatHash = (hash) => {
    if (!hash) return 'N/A';
    return `${hash.substring(0, 8)}...${hash.substring(hash.length - 8)}`;
  };

  if (loadError) return (
    <div className="card max-w-md mx-auto mt-8" role="alert">
      <p>Could not load ledger page {page}.</p>
      <button className="btn-primary mt-4" disabled={loading} onClick={loadData}>Retry</button>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col gap-4 md:flex-row md:justify-between md:items-end mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] flex items-center gap-2">
            <BookOpen size={20} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Audit ledger
          </h1>
          <p className="text-[var(--ink-muted)] mt-1">Tamper-evident audit trail</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={verifyChain}
            disabled={verifying}
            className="btn-primary min-h-[44px] inline-flex items-center gap-2"
          >
            {verifying ? (
              <RefreshCw size={16} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
            ) : (
              <Shield size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
            {verifying ? 'Verifying' : 'Verify chain'}
          </button>
          <button className="btn-secondary min-h-[44px]" onClick={() => {
            const report = { exportedAt: new Date(), page, totalPages, entries };
            const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = "audit-page-" + page + ".json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>Export page</button>
          <button onClick={loadData} className="btn-secondary min-h-[44px] inline-flex items-center gap-2">
            <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Verification Result */}
      {verificationResult && (
        <div className={`mb-6 p-4 rounded-xl border flex items-start gap-3 text-sm ${
          verificationResult.valid 
            ? 'bg-[var(--mint-tint)] border-[var(--line-strong)] text-[var(--ink)]' 
            : 'bg-red-50 border-red-200 text-red-900'
        }`}>
          {verificationResult.valid ? (
            <>
              <CheckCircle size={18} strokeWidth={1.5} className="text-[var(--sea)] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium">Chain verified</p>
                <p className="text-[var(--ink-subtle)] tabular-nums mt-0.5">
                  {verificationResult.message} · {verificationResult.totalBlocks} blocks · {verificationResult.verificationTime}
                </p>
              </div>
            </>
          ) : (
            <>
              <XCircle size={18} strokeWidth={1.5} className="text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium">{verificationResult.valid === null ? 'Verification unavailable' : 'Verification failed'}</p>
                <p className="mt-0.5">{verificationResult.message}</p>
              </div>
            </>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          ['Total blocks', stats?.totalBlocks || 0],
          ['Blocks (24h)', stats?.recentBlocks24h || 0],
          ['Latest block', `#${stats?.latestBlockNumber || 0}`],
          ['Transaction types', stats?.byType?.length || 0]
        ].map(([label, value]) => (
          <div key={label} className="card">
            <p className="text-sm text-[var(--ink-muted)]">{label}</p>
            <p className="text-3xl font-medium text-[var(--ink)] tabular-nums mt-2">{value}</p>
          </div>
        ))}
      </div>

      {/* Ledger Entries */}
      <div className="card">
        <h2 className="text-base font-medium text-[var(--ink)] mb-4">Ledger entries</h2>
        
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.blockNumber}
              className="border border-[var(--line)] rounded-xl overflow-hidden"
            >
              {/* Entry Header */}
              <button
                type="button"
                aria-expanded={expandedEntry === entry.blockNumber}
                onClick={() => toggleExpand(entry.blockNumber)}
                className="w-full text-left flex items-center justify-between gap-4 p-4 bg-[var(--paper)] hover:bg-[var(--surface-muted)] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="shrink-0 w-12 h-10 bg-[var(--mint-tint)] text-[var(--ink)] rounded-lg flex items-center justify-center text-sm font-mono font-medium tabular-nums">
                    #{entry.blockNumber}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ink)] capitalize">{entry.type?.replaceAll('_', ' ')}</p>
                    <p className="text-sm text-[var(--ink-muted)] truncate">{entry.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right hidden md:block">
                    <p className="text-xs font-mono text-[var(--ink-subtle)]">{formatHash(entry.hash)}</p>
                    <p className="text-xs text-[var(--ink-muted)] tabular-nums mt-0.5">
                      {new Date(entry.timestamp).toLocaleString()}
                    </p>
                  </div>
                  {expandedEntry === entry.blockNumber ? (
                    <ChevronUp size={16} strokeWidth={1.5} className="text-[var(--ink-muted)]" aria-hidden="true" />
                  ) : (
                    <ChevronDown size={16} strokeWidth={1.5} className="text-[var(--ink-muted)]" aria-hidden="true" />
                  )}
                </div>
              </button>

              {/* Expanded Details */}
              {expandedEntry === entry.blockNumber && (
                <div className="p-4 bg-white border-t border-[var(--line)]">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-[var(--ink-muted)] mb-1 flex items-center gap-1.5">
                        <Hash size={14} strokeWidth={1.5} aria-hidden="true" /> Block hash
                      </p>
                      <p className="font-mono text-xs bg-[var(--surface-muted)] text-[var(--ink-subtle)] p-2.5 rounded-lg break-all">
                        {entry.hash}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--ink-muted)] mb-1 flex items-center gap-1.5">
                        <Link2 size={14} strokeWidth={1.5} aria-hidden="true" /> Previous hash
                      </p>
                      <p className="font-mono text-xs bg-[var(--surface-muted)] text-[var(--ink-subtle)] p-2.5 rounded-lg break-all">
                        {entry.previousHash || 'Genesis block'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--ink-muted)] mb-1 flex items-center gap-1.5">
                        <Clock size={14} strokeWidth={1.5} aria-hidden="true" /> Timestamp
                      </p>
                      <p className="text-[var(--ink)] tabular-nums">{new Date(entry.timestamp).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--ink-muted)] mb-1">Transaction type</p>
                      <p className="text-[var(--ink)] capitalize">{entry.type?.replaceAll('_', ' ')}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-4 mt-6">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn-secondary min-h-[40px]"
            >
              Previous
            </button>
            <span className="text-sm text-[var(--ink-subtle)] tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="btn-secondary min-h-[40px]"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default LedgerExplorer;