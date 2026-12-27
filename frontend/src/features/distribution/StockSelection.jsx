import { Package, Plus, Minus, Loader, Send } from 'lucide-react';
export default function StockSelection({
  selectedBeneficiary,
  verified,
  resources,
  selectedItems,
  submitting,
  availableFor,
  addItem,
  updateQuantity,
  handleSubmit,
  isPendingReview
}) {
  return (
    <>
      {/* Right: Item Selection */}
      <div className="space-y-6">
        {/* Available Resources */}
        <div className="card">
          <h3 className="text-lg font-semibold mb-4 flex items-center">
            <Package className="w-5 h-5 mr-2 text-primary-600" />
            Available Resources
          </h3>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {!resources.length && (
              <p className="text-gray-600 text-sm">No stock available for distribution.</p>
            )}
            {resources.map((resource) => (
              <div key={resource._id} className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <div className="font-medium">{resource.name}</div>
                  <div className="text-sm text-gray-500">
                    {availableFor(resource)} {resource.unit} available
                  </div>
                </div>
                <button
                  aria-label={'Add ' + resource.name}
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
              {selectedItems.map((item) => (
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
                      aria-label={'Decrease ' + item.itemName}
                      onClick={() => updateQuantity(item.resourceId, -1)}
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <button
                      aria-label={'Increase ' + item.itemName}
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
    </>
  );
}
