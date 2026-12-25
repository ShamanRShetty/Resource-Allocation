import { useState, useEffect } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { recoveryAPI, beneficiaryAPI } from '@/services/api';
import { queueLossReport } from '@/offline/indexedDB';
import { cached, remember } from '@/offline/fieldCache';

export function useRecovery() {
  const { user, isOnline } = useAuth();
  const [families, setFamilies] = useState(() => cached('families'));
  const [cases, setCases] = useState([]);
  const [caseError, setCaseError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gps, setGps] = useState(null);
  async function load() {
    try {
      const [list, reports] = await Promise.all([
        beneficiaryAPI.getAll({ limit: 500, status: 'active' }),
        recoveryAPI.cases()
      ]);
      setFamilies(list.data.beneficiaries);
      remember('families', list.data.beneficiaries);
      setCases(reports.data.cases);
      setCaseError('');
      setLoaded(true);
    } catch {
      setCaseError('Could not refresh cases. Showing available local information.');
    }
  }
  useEffect(() => {
    if (isOnline) load();
  }, [isOnline]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const data = {
      ...Object.fromEntries(fields),
      ...gps,
      recoveryNeeds: fields.getAll('service'),
      offlineId: crypto.randomUUID()
    };
    setBusy(true);
    try {
      let queued = !isOnline;
      if (isOnline) {
        try {
          await recoveryAPI.report(data);
        } catch (error) {
          if (!error.offline) throw error;
          queued = true;
        }
      }
      if (queued) await queueLossReport(data);
      form.reset();
      setGps(null);
      setMessage(queued ? 'Saved on this device for sync.' : 'Report saved. Household priority updated.');
      if (!queued) await load();
    } catch (error) {
      setMessage(error.response?.data.message || error.message);
    } finally {
      setBusy(false);
    }
  }

  async function assign(event, id) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await recoveryAPI.update(id, data);
      setMessage('Recovery progress saved.');
      await load();
    } catch (error) {
      setMessage(error.response?.data.message || error.message);
    }
  }
  const createProgram = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await recoveryAPI.createProgram(Object.fromEntries(new FormData(form)));
      form.reset();
      setMessage('Program added. Matching referrals refreshed.');
      await load();
    } catch (error) {
      setMessage(error.response?.data.message || error.message);
    }
  };

  return {
    user,
    isOnline,
    families,
    cases,
    caseError,
    loaded,
    message,
    setMessage,
    busy,
    locating,
    setLocating,
    gps,
    setGps,
    load,
    submit,
    assign,
    createProgram
  };
}
