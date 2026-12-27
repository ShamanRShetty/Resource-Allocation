import { useState, useEffect } from 'react';
import { Modal, Button } from './Kit';
import { X } from 'lucide-react';
export default function Feedback() {
  const [question, ask] = useState(null),
    [message, show] = useState('');
  useEffect(() => {
    const confirm = (e) => ask(e.detail),
      notify = (e) => show(e.detail);
    window.addEventListener('confirm-action', confirm);
    window.addEventListener('toast', notify);
    return () => {
      window.removeEventListener('confirm-action', confirm);
      window.removeEventListener('toast', notify);
    };
  }, []);
  function finish(result) {
    question.resolve(result);
    ask(null);
  }
  return (
    <>
      {question && (
        <Modal title={question.label} close={() => finish(false)}>
          <p>{question.message}</p>
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => finish(false)}>
              Cancel
            </Button>
            <Button onClick={() => finish(true)}>{question.label}</Button>
          </div>
        </Modal>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
          <Button variant="icon" aria-label="Dismiss" onClick={() => show('')}>
            <X size={18} />
          </Button>
        </div>
      )}
    </>
  );
}
export function toast(message) {
  window.dispatchEvent(new CustomEvent('toast', { detail: message }));
}

export function confirmAction({ label = 'Confirm', message = '' } = {}) {
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent('confirm-action', {
        detail: { label, message, resolve },
      })
    );
  });
}
