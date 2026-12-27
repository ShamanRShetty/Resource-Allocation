import { useDonationForm } from './useDonationForm';
export default function DonationForm({ message, setMessage, onSaved }) {
  const { register, saving, submit } = useDonationForm({ setMessage, onSaved });
  return (
    <form
      className="bg-white border border-[var(--line)] rounded-2xl p-6 mb-6 space-y-4 shadow-sm"
      onSubmit={submit}
    >
      <h2 className="font-medium text-base text-[var(--ink)]">Record a delivered donation</h2>
      <div className="supply-entry gap-3">
        <label>
          Supply name
          <input
            className="input flex-1 min-w-[180px]"
            {...register('name')}
            placeholder="Supply name"
            required
          />
        </label>
        <label>
          Resource type
          <select className="input" aria-label="Resource type" {...register('type')}>
            {['water', 'food', 'shelter', 'medicine', 'clothing', 'hygiene', 'other'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input
            className="input w-28 tabular-nums"
            required
            type="number"
            min="1"
            {...register('quantity', { valueAsNumber: true })}
            placeholder="Qty"
          />
        </label>
        <label>
          Unit
          <input className="input w-28" {...register('unit')} placeholder="Unit" required />
        </label>
        <label>
          USD per unit
          <input
            className="input w-36 tabular-nums"
            required
            type="number"
            min="0.01"
            step="0.01"
            {...register('unitValue', { valueAsNumber: true })}
            placeholder="USD per unit"
          />
        </label>
        <button disabled={saving} className="btn-primary min-h-[44px]">
          Record donation
        </button>
      </div>
      {message && (
        <p role="status" className="text-sm text-[var(--ink-subtle)]">
          {message}
        </p>
      )}
    </form>
  );
}
