import { useStockForm } from './useStockForm';
export default function StockForm({ setSavingStock, setError, onSaved }) {
  const { addStock } = useStockForm({ setSavingStock, setError, onSaved });
  return (
    <form className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-[var(--line)]" onSubmit={addStock}>
      <input className="input flex-1 min-w-[180px]" required name="name" placeholder="Supply name" />
      <select className="input" name="type" aria-label="Supply type">
        {['water', 'food', 'shelter', 'medicine', 'hygiene', 'clothing', 'other'].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <input
        className="input w-28 tabular-nums"
        required
        name="quantity"
        type="number"
        min="1"
        placeholder="Qty"
      />
      <input className="input w-36" required name="unit" placeholder="Unit (e.g. litres)" />
      <button className="btn-primary min-h-[44px]">Add stock</button>
    </form>
  );
}
