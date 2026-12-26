import { useState } from 'react';
import api from '@/services/api';
import { useQuery } from '@tanstack/react-query';
export function useSecurity() {
  const [notice, setNotice] = useState('');
  const [busy, pending] = useState(false);
  async function run(path, data, method = 'post', done) {
    setNotice('');
    pending(true);
    try {
      const response = await api.request({ url: '/auth/' + path, data, method });
      setNotice('Saved');
      done?.(response.data);
    } catch (e) {
      setNotice(e.response?.data?.message || 'Unable to reach account service. Try again online.');
    } finally {
      pending(false);
    }
  }
  function submit(path, method, done) {
    return (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      run(path, Object.fromEntries(new FormData(form)), method, (result) => {
        form.reset();
        done?.(result);
      });
    };
  }
  return { run, submit, busy, notice };
}
export function useDirectory(path) {
  return useQuery({
    queryKey: ['security', path],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => (await api.get('/auth/' + path, { signal })).data
  });
}
