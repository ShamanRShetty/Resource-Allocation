import { Plus, Trash2, Heart } from 'lucide-react';
export default function AssessmentNeeds({ register, fields, removeNeed, addNeed, needTypes, priorities }) {
  return (
    <>
      {/* Needs */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center">
            <Heart className="w-5 h-5 mr-2 text-primary-600" />
            Needs Assessment
          </h3>
          <button type="button" onClick={addNeed} className="btn-secondary text-sm">
            <Plus className="w-4 h-4 mr-1" />
            Add Need
          </button>
        </div>

        {fields.map((need, index) => (
          <div key={need.id} className="need-row mb-3 p-3 bg-gray-50 rounded-lg">
            <select aria-label="Supply type" {...register(`needs.${index}.type`)} className="input flex-1">
              {needTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <select aria-label="Priority" {...register(`needs.${index}.priority`)} className="input w-32">
              {priorities.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="number"
              aria-label="Quantity"
              {...register(`needs.${index}.quantity`, { valueAsNumber: true })}
              className="input w-20"
              min="1"
            />
            <button
              type="button"
              aria-label="Remove need"
              onClick={() => removeNeed(index)}
              className="p-2 text-red-600 hover:bg-red-100 rounded"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}

        {fields.length === 0 && <p className="text-gray-500 text-sm">No needs added yet</p>}
      </div>
    </>
  );
}
