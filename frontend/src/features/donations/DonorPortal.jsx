import { Metric } from '@/components/ui/Kit';
import { Wallet, Users, Boxes, ChartPie } from 'lucide-react';
import { Heart, RefreshCw, CheckCircle, XCircle, Eye, Copy, Hash, Clock, Search } from 'lucide-react';
import BreakdownChart from '@/components/charts/BreakdownChart';
import { EmptyState } from '@/components/ui/States';
import DonationForm from './DonationForm';
import { useDonorPortal } from './useDonorPortal';
/**
 * Donor Portal Page (FIXED VERSION)
 *
 * Now shows transaction hashes that donors can verify
 * - Recent distributions with copyable hashes
 * - Easy verification flow
 */

const DonorPortal = () => {
  const {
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
  } = useDonorPortal();
  const COLORS = ['#2563eb', '#0f766e', '#4c635d', '#73a59a', '#b8efd7'];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-6 h-6 animate-spin text-[var(--sea)]" aria-hidden="true" />
      </div>
    );
  }

  const statCards = [
    {
      title: 'Total value',
      value: stats?.stats?.totalValue == null ? '—' : `$${stats.stats.totalValue.toLocaleString()}`
    },
    { title: 'Beneficiaries helped', value: stats?.stats?.beneficiariesHelped?.toLocaleString() ?? '—' },
    { title: 'Resources provided', value: stats?.stats?.resourcesProvided?.toLocaleString() ?? '—' },
    { title: 'Distribution rate', value: stats?.stats?.distributionRate ?? '—' }
  ];

  const typeData =
    stats?.stats?.byType?.map((t) => ({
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
      <DonationForm message={message} setMessage={setMessage} onSaved={loadData} />

      {loadError ? (
        <p role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
          Contribution data unavailable. Use Refresh to retry.
        </p>
      ) : (
        <>
          {/* Stat Cards */}
          <div className="metrics mb-6">
            {statCards.map((card, i) => (
              <Metric
                key={card.title}
                {...card}
                tone={['blue', 'teal', 'violet', 'amber'][i]}
                icon={[Wallet, Users, Boxes, ChartPie][i]}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Donations by Type */}
            <div className="card">
              <h3 className="text-base font-medium text-[var(--ink)] mb-4">Donations by type</h3>
              {typeData.length > 0 ? (
                <BreakdownChart data={typeData} dataKey="value" colors={COLORS} />
              ) : (
                <EmptyState>No donation data available</EmptyState>
              )}
            </div>

            {/* Verify Transaction */}
            <div className="card">
              <h3 className="text-base font-medium text-[var(--ink)] mb-4 flex items-center gap-2">
                <CheckCircle
                  size={16}
                  strokeWidth={1.5}
                  className="text-[var(--ink-subtle)]"
                  aria-hidden="true"
                />
                Verify transaction
              </h3>

              <p className="text-sm text-[var(--ink-muted)] mb-4">
                Copy a transaction hash from the list below, paste it here, and click Verify to confirm it is
                recorded on the ledger.
              </p>

              <div className="flex gap-2 mb-4">
                <div className="relative flex-1">
                  <Hash
                    size={16}
                    strokeWidth={1.5}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={verifyHash}
                    disabled={verifying}
                    onChange={(e) => {
                      setVerifyHash(e.target.value);
                      setVerificationResult(null);
                    }}
                    onKeyPress={(e) => e.key === 'Enter' && verifyTransaction()}
                    aria-label="Transaction hash"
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
                <div
                  className={`p-4 rounded-xl border text-sm ${
                    verificationResult.verified
                      ? 'bg-[var(--mint-tint)] border-[var(--line-strong)] text-[var(--ink)]'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {verificationResult.verified ? (
                    <div>
                      <div className="flex items-center gap-2 font-medium mb-2">
                        <CheckCircle
                          size={16}
                          strokeWidth={1.5}
                          className="text-[var(--sea)]"
                          aria-hidden="true"
                        />
                        Verified on ledger
                      </div>
                      <div className="space-y-1 text-[var(--ink-subtle)] tabular-nums">
                        {verificationResult.transaction?.beneficiary && (
                          <p>
                            <span className="font-medium text-[var(--ink)]">Beneficiary:</span>{' '}
                            {verificationResult.transaction.beneficiary}
                          </p>
                        )}
                        {verificationResult.transaction?.date && (
                          <p>
                            <span className="font-medium text-[var(--ink)]">Date:</span>{' '}
                            {new Date(verificationResult.transaction.date).toLocaleString()}
                          </p>
                        )}
                        {verificationResult.transaction?.totalValue && (
                          <p>
                            <span className="font-medium text-[var(--ink)]">Value:</span> $
                            {verificationResult.transaction.totalValue}
                          </p>
                        )}
                        {verificationResult.blockchain?.blockNumber && (
                          <p>
                            <span className="font-medium text-[var(--ink)]">Block:</span> #
                            {verificationResult.blockchain.blockNumber}
                          </p>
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
              <span className="text-xs text-[var(--ink-muted)]">
                Select copy or verify to inspect any hash
              </span>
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
                      <tr
                        key={index}
                        className="border-b border-[var(--line)] last:border-b-0 text-sm hover:bg-[var(--paper)]"
                      >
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
                                <CheckCircle
                                  size={16}
                                  strokeWidth={1.5}
                                  className="text-[var(--sea)]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Copy
                                  size={16}
                                  strokeWidth={1.5}
                                  className="text-[var(--ink-subtle)]"
                                  aria-hidden="true"
                                />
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
                              <Eye
                                size={16}
                                strokeWidth={1.5}
                                className="text-[var(--sea)]"
                                aria-hidden="true"
                              />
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
                    <div
                      key={index}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--paper)] border border-[var(--line)] rounded-xl text-sm"
                    >
                      <div>
                        <span className="font-medium text-[var(--ink)]">
                          {dist.beneficiary?.name || 'Beneficiary'}
                        </span>
                        <span className="text-[var(--ink-muted)] ml-2">
                          {dist.items?.map((i) => `${i.quantity} ${i.itemName}`).join(', ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-xs text-[var(--ink-muted)]">
                          {new Date(dist.distributionDate).toLocaleDateString()}
                        </span>
                        {dist.trackingId && (
                          <a
                            className="text-[var(--sea)] font-medium hover:underline"
                            href={'/track/' + dist.trackingId}
                          >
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
        </>
      )}
    </div>
  );
};

export default DonorPortal;
