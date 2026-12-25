import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { donorAPI } from '@/services/api';

const schema = z.object({
  name: z.string().trim().min(1),
  quantity: z.number().int().positive(),
  type: z.string().min(1),
  unit: z.string().trim().min(1),
  unitValue: z.number().positive()
});

export function useDonationForm({ setMessage, onSaved }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting: saving }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { type: 'water' }
  });
  const submit = handleSubmit(
    async (data) => {
      try {
        await donorAPI.donate(data);
        setMessage('Donation recorded in inventory');
        reset();
        await onSaved();
      } catch (error) {
        setMessage(error.response?.data.message || 'Could not record donation');
      }
    },
    () => setMessage('Enter a supply name, quantity, unit and unit value.')
  );

  return { register, saving, submit };
}
