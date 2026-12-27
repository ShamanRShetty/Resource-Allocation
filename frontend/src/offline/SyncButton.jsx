import { CloudUpload } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/app/providers/authContext';
import { getOfflineQueue, syncOfflineData } from '@/offline/indexedDB';

export default function SyncButton({ onSyncComplete }) {
  const { isOnline } = useAuth();
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => getOfflineQueue(true).then((rows) => setCount(rows.length));
    const show = ({ detail }) => {
      refresh();
      if (detail.count || detail.errors.length) {
        setMessage(detail.errors[0] || 'Synced ' + detail.count);
        if (detail.count) onSyncComplete?.();
      }
    };
    refresh();
    window.addEventListener('queue-change', refresh);
    window.addEventListener('queue-result', show);
    return () => {
      window.removeEventListener('queue-change', refresh);
      window.removeEventListener('queue-result', show);
    };
  }, [onSyncComplete]);

  async function sync() {
    setBusy(true);
    try {
      await syncOfflineData();
    } catch {
      setMessage('Sync interrupted. Pending records retained.');
      setCount((await getOfflineQueue(true)).length);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-xs">
      <button
        type="button"
        disabled={!isOnline || busy || !count}
        onClick={sync}
        className="sync-control rounded-lg px-3 py-2"
      >
        <CloudUpload size={17} /> {busy ? 'Syncing…' : 'Sync'} · {count} pending
      </button>
      <p role="status" className="text-sm mt-1">
        {message}
      </p>
    </div>
  );
}
