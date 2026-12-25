import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const numberInput = z.union([z.string(), z.number()]);
const household = z.looseObject({
  name: z.string().trim().min(1).max(150),
  familySize: numberInput.refine(
    (value) => value === '' || (Number.isSafeInteger(Number(value)) && Number(value) >= 1)
  ),
  age: numberInput.refine((value) => value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0)),
  needs: z.array(
    z.union([
      z.string(),
      z.looseObject({ type: z.string(), priority: z.string(), quantity: z.number().int().positive() })
    ])
  )
});

export function useHouseholdForm(defaultValues) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { isSubmitting }
  } = useForm({ defaultValues, resolver: zodResolver(household) });
  return { register, submit: handleSubmit, control, setValue, reset, submitting: isSubmitting };
}
