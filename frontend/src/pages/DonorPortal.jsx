/**
 * Donor Portal Page (FIXED VERSION)
 * 
 * Now shows transaction hashes that donors can verify
 * - Recent distributions with copyable hashes
 * - Easy verification flow
 */

import React, { useState, useEffect } from 'react';
import api, { donorAPI } from '../utils/api';
import { 
  Heart, Users, Package, DollarSign, RefreshCw, 
  CheckCircle, XCircle, TrendingUp, Eye, Copy, 
  ExternalLink, Hash, Clock, Search
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

const DonorPortal = () => {
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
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
      setLedgerEntries(data.recentAidDistributions.filter(d => d.ledgerEntry).map(d => ({
        ...d.ledgerEntry, description: d.items.map(i => i.quantity + ' ' + i.itemName).join(', ')
      })));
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
        error: error.response?.status === 404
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

  const COLORS = ['#096c60', '#143b36', '#4c635d', '#73a59a', '#b8efd7'];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-6 h-6 animate-spin text-[var(--sea)]" aria-hidden="true" />
      </div>
    );
  }

  const statCards = [
    { title: 'Total value', value: `$${stats?.stats?.totalValue?.toLocaleString() || 0}` },
    { title: 'Beneficiaries helped', value: stats?.stats?.beneficiariesHelped?.toLocaleString() || 0 },
    { title: 'Resources provided', value: stats?.stats?.resourcesProvided?.toLocaleString() || 0 },
    { title: 'Distribution rate', value: stats?.stats?.distributionRate || '0%' }
  ];

  const typeData = stats?.stats?.byType?.map(t => ({
    name: t._id,
    value: t.totalQuantity
  })) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-end mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] flex items-center gap-2">
            <Heart size={20} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Donor portal
          </h1>
          <p className="text-[var(--ink-muted)] mt-1">Track your impact and verify distributions</p>
        </div>
        <button onClick={loadData} className="btn-secondary min-h-[44px] inline-flex items-center gap-2">
          <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Record Donation */}
      <form className="bg-white border border-[var(--line)] rounded-2xl p-6 mb-6 space-y-4 shadow-sm" onSubmit={async e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        setSaving(true);
        try {
          await api.post('/donations/create', { ...data, quantity: Number(data.quantity), unitValue: Number(data.unitValue) });
          setMessage('Donation recorded in inventory');
          form.reset();
          await loadData();
        } catch (error) { setMessage(error.response?.data.message || 'Could not record donation'); }
        finally { setSaving(false); }
      }}>
        <h2 className="font-medium text-base text-[var(--ink)]">Record a delivered donation</h2>
        <div className="flex flex-wrap gap-3">
          <input className="input flex-1 min-w-[180px]" name="name" placeholder="Supply name" required />
          <select className="input" aria-label="Resource type" name="type">{['water','food','shelter','medicine','clothing','hygiene','other'].map(t => <option key={t}>{t}</option>)}</select>
          <input className="input w-28 tabular-nums" required type="number" min="1" name="quantity" placeholder="Qty" />
          <input className="input w-28" name="unit" placeholder="Unit" required />
          <input className="input w-36 tabular-nums" required type="number" min="0.01" step="0.01" name="unitValue" placeholder="USD per unit" />
          <button disabled={saving} className="btn-primary min-h-[44px]">Record donation</button>
        </div>
        {message && <p role="status" className="text-sm text-[var(--ink-subtle)]">{message}</p>}
      </form>

      {loadError ? (
        <p role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
          Contribution data unavailable. Use Refresh to retry.
        </p>
      ) : (
      <>
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((card) => (
          <div key={card.title} className="card">
            <p className="text-sm text-[var(--ink-muted)]">{card.title}</p>
            <p className="text-3xl font-medium text-[var(--ink)] tabular-nums mt-2">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Donations by Type */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4">Donations by type</h3>
          {typeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={typeData}
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {typeData.map((_, index) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-[var(--ink-muted)]">
              No donation data available
            </div>
          )}
        </div>

        {/* Verify Transaction */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4 flex items-center gap-2">
            <CheckCircle size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Verify transaction
          </h3>
          
          <p className="text-sm text-[var(--ink-muted)] mb-4">
            Copy a transaction hash from the list below, paste it here, and click Verify to confirm it is recorded on the ledger.
          </p>
          
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <Hash size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={verifyHash}
                disabled={verifying}
                onChange={(e) => {
                  setVerifyHash(e.target.value);
                  setVerificationResult(null);
                }}
                onKeyPress={(e) => e.key === 'Enter' && verifyTransaction()}
                placeholder="Transaction hash"
                className="input pl-10 font-mono text-sm"
              />
            </div>
            <button 
              onClick={() => verifyTransaction()} 
              disabled={verifying || !verifyHash.trim()}
              className="btn-primary min-h-[44px] inline-flex items-center gap-2"
            >
              {verifying ? (
                <RefreshCw size={16} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <Search size={16} strokeWidth={1.5} aria-hidden="true" />
                  Verify
                </>
              )}
            </button>
          </div>

          {/* Verification Result */}
          {verificationResult && (
            <div className={`p-4 rounded-xl border text-sm ${
              verificationResult.verified
                ? 'bg-[var(--mint-tint)] border-[var(--line-strong)] text-[var(--ink)]'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}>
              {verificationResult.verified ? (
                <div>
                  <div className="flex items-center gap-2 font-medium mb-2">
                    <CheckCircle size={16} strokeWidth={1.5} className="text-[var(--sea)]" aria-hidden="true" />
                    Verified on ledger
                  </div>
                  <div className="space-y-1 text-[var(--ink-subtle)] tabular-nums">
                    {verificationResult.transaction?.beneficiary && (
                      <p><span className="font-medium text-[var(--ink)]">Beneficiary:</span> {verificationResult.transaction.beneficiary}</p>
                    )}
                    {verificationResult.transaction?.date && (
                      <p><span className="font-medium text-[var(--ink)]">Date:</span> {new Date(verificationResult.transaction.date).toLocaleString()}</p>
                    )}
                    {verificationResult.transaction?.totalValue && (
                      <p><span className="font-medium text-[var(--ink)]">Value:</span> ${verificationResult.transaction.totalValue}</p>
                    )}
                    {verificationResult.blockchain?.blockNumber && (
                      <p><span className="font-medium text-[var(--ink)]">Block:</span> #{verificationResult.blockchain.blockNumber}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <XCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{verificationResult.error || 'Transaction not found or invalid'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History with Hashes */}
      <div className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h3 className="text-base font-medium text-[var(--ink)] flex items-center gap-2">
            <Clock size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
            Recent aid distributions
          </h3>
          <span className="text-xs text-[var(--ink-muted)]">Select copy or verify to inspect any hash</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full tabular-nums">
            <thead>
              <tr className="text-left text-xs font-medium text-[var(--ink-muted)] border-b border-[var(--line)]">
                <th className="pb-3 pr-4">Block</th>
                <th className="pb-3 pr-4">Description</th>
                <th className="pb-3 pr-4">Date</th>
                <th className="pb-3 pr-4">Transaction hash</th>
                <th className="pb-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {ledgerEntries.length > 0 ? (
                ledgerEntries.map((entry, index) => (
                  <tr key={index} className="border-b border-[var(--line)] last:border-b-0 text-sm hover:bg-[var(--paper)]">
                    <td className="py-3 pr-4">
                      <span className="font-mono text-xs text-[var(--ink-subtle)]">
                        #{entry.blockNumber}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[var(--ink)]">{entry.description || entry.type}</td>
                    <td className="py-3 pr-4 text-[var(--ink-muted)]">
                      {new Date(entry.timestamp).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4">
                      <code className="bg-[var(--surface-muted)] px-2 py-1 rounded text-xs font-mono text-[var(--ink-subtle)]">
                        {formatHash(entry.hash)}
                      </code>
                    </td>
                    <td className="py-3">
                      <div className="flex gap-1">
                        <button
                          onClick={() => copyToClipboard(entry.hash)}
                          className="p-2 hover:bg-[var(--surface-muted)] rounded-lg transition-colors"
                          title="Copy hash"
                          aria-label="Copy hash"
                        >
                          {copiedHash === entry.hash ? (
                            <CheckCircle size={16} strokeWidth={1.5} className="text-[var(--sea)]" aria-hidden="true" />
                          ) : (
                            <Copy size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          onClick={() => {
                            setVerifyHash(entry.hash);
                            verifyTransaction(entry.hash);
                          }}
                          className="p-2 hover:bg-[var(--mint-tint)] rounded-lg transition-colors"
                          disabled={verifying}
                          title="Verify transaction"
                          aria-label="Verify transaction"
                        >
                          <Eye size={16} strokeWidth={1.5} className="text-[var(--sea)]" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-sm text-[var(--ink-muted)]">
                    No transactions found. Aid distributions will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Recent Distributions */}
        {stats?.recentAidDistributions?.length > 0 && (
          <div className="mt-6 pt-6 border-t border-[var(--line)]">
            <h4 className="text-sm font-medium text-[var(--ink)] mb-3">Recent distributions</h4>
            <div className="space-y-2">
              {stats.recentAidDistributions.slice(0, 5).map((dist, index) => (
                <div key={index} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--paper)] border border-[var(--line)] rounded-xl text-sm">
                  <div>
                    <span className="font-medium text-[var(--ink)]">{dist.beneficiary?.name || 'Beneficiary'}</span>
                    <span className="text-[var(--ink-muted)] ml-2">
                      {dist.items?.map(i => `${i.quantity} ${i.itemName}`).join(', ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-xs text-[var(--ink-muted)]">
                      {new Date(dist.distributionDate).toLocaleDateString()}
                    </span>
                    {dist.trackingId && (
                      <a className="text-[var(--sea)] font-medium hover:underline" href={'/track/' + dist.trackingId}>
                        Journey
                      </a>
                    )}
                    {dist.transactionHash && (
                      <button
                        onClick={() => copyToClipboard(dist.transactionHash)}
                        className="text-xs bg-[var(--mint-tint)] text-[var(--ink)] border border-[var(--line-strong)] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Copy size={12} strokeWidth={1.5} aria-hidden="true" />
                        {copiedHash === dist.transactionHash ? 'Copied' : 'Copy hash'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      </>)}
    </div>
  );
};

export default DonorPortal;