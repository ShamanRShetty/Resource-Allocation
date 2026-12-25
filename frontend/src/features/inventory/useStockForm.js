import { logisticsAPI } from '@/services/api';

export function useStockForm({ setSavingStock, setError, onSaved }) {
  const addStock = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      setSavingStock(true);
      await logisticsAPI.addResource({ ...data, quantity: Number(data.quantity) });
      form.reset();
      await onSaved();
    } catch (error) {
      setError(error.response?.data.message || 'Could not add stock');
    } finally {
      setSavingStock(false);
    }
  };

  return { addStock };
}
