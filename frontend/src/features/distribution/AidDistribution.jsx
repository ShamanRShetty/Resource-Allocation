import SyncButton from '@/offline/SyncButton';
import { useDistribution } from './useDistribution';
import RecipientSearch from './RecipientSearch';
import RecipientVerification from './RecipientVerification';
import StockSelection from './StockSelection';
import { CheckCircle, AlertCircle } from 'lucide-react';
export default function AidDistribution() {
  const { isOnline, success, error, loadResources, recipientSearch, recipientVerification, stockSelection } =
    useDistribution();
  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Aid Distribution</h1>
          <p className="text-gray-600">Distribute aid with biometric face verification</p>
        </div>
        <SyncButton onSyncComplete={loadResources} />
        {!isOnline && (
          <p>
            Offline lookup covers up to 500 recently loaded households for 24 hours. Stock and eligibility
            require confirmation. Face verification requires connectivity.
          </p>
        )}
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
          <RecipientSearch {...recipientSearch} />
          <RecipientVerification {...recipientVerification} />
        </div>

        <StockSelection {...stockSelection} />
      </div>
    </div>
  );
}
