export function confirmAction(message, label) {
  return new Promise((resolve) =>
    window.dispatchEvent(new CustomEvent('confirm-action', { detail: { message, label, resolve } }))
  );
}
export function toast(message) {
  window.dispatchEvent(new CustomEvent('toast', { detail: message }));
}
