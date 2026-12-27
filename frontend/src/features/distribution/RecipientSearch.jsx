import { Search, Loader } from 'lucide-react';
export default function RecipientSearch({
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
}) {
  return (
    <>
      {/* Search */}
      <div className="card">
        <h3 className="text-lg font-semibold mb-4">Find Beneficiary</h3>
        <div className="flex space-x-2">
          <input
            type="text"
            value={searchQuery}
            disabled={searching}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchResults([]);
            }}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            aria-label="Beneficiary name or ID"
            placeholder="Search by name or ID..."
            className="input flex-1"
          />
          <button
            aria-label="Search beneficiaries"
            onClick={handleSearch}
            disabled={searching}
            className="btn-primary"
          >
            {searching ? <Loader className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </div>

        {/* Search Results */}
        {searchResults.length > 0 && (
          <div className="mt-4 space-y-2 max-h-60 overflow-y-auto">
            {searchResults.map((b) => (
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
                      <span className="ml-2 px-2 py-0.5 text-xs rounded bg-red-100 text-red-700">
                        Pending Review
                      </span>
                    )}
                    {b.duplicateReview?.status === 'possible' && (
                      <span className="ml-2 px-2 py-0.5 text-xs rounded bg-yellow-100 text-yellow-700">
                        Possible Match
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-gray-500">
                    {b.nationalId || 'No ID'} • {b.address?.district}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
