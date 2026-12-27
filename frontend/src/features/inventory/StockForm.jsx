import { useStockForm } from './useStockForm';
export default function StockForm({ setSavingStock, setError, onSaved }) {
  const { addStock } = useStockForm({ setSavingStock, setError, onSaved });
  return (
    <form className="supply-entry gap-3 mt-4 pt-4 border-t border-[var(--line)]" onSubmit={addStock}>
      <label>
        Supply name
        <input className="input flex-1 min-w-[180px]" required name="name" placeholder="Supply name" />
      </label>
      <label>
        Resource type
        <select className="input" name="type" aria-label="Supply type">
          {['water', 'food', 'shelter', 'medicine', 'hygiene', 'clothing', 'other'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Quantity
        <input
          className="input w-28 tabular-nums"
          required
          name="quantity"
          type="number"
          min="1"
          placeholder="Qty"
        />
      </label>
      <label>
        Unit
        <input className="input w-36" required name="unit" placeholder="Unit (e.g. litres)" />
      </label>
      <button className="btn-primary min-h-[44px]">Add stock</button>
    </form>
  );
}
