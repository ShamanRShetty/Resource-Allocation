import { ownerId } from './indexedDB';

// Only retain a short-lived lookup list. Never cache photos, national IDs, phone numbers or templates.
const key = (type) => 'field:' + ownerId() + ':' + type;
export function cached(type) {
  const saved = JSON.parse(localStorage.getItem(key(type)) || 'null');
  if (saved && Date.now() - saved.time < 86400000) return saved.rows;
  localStorage.removeItem(key(type));
  return [];
}

export function remember(type, rows) {
  const data =
    type === 'stock'
      ? rows.map(({ _id, name, type, unit, unitValue, reservations, availableQuantity }) => ({
          _id,
          name,
          type,
          unit,
          unitValue,
          reservations,
          availableQuantity
        }))
      : rows.map(({ _id, name, address, duplicateReview, faceStatus, biometric }) => ({
          _id,
          name,
          address: { district: address?.district },
          duplicateReview: { status: duplicateReview?.status },
          faceStatus:
            biometric?.faceImagePath || biometric?.faceEmbedding?.length ? 'enrolled' : faceStatus
        }));
  try {
    localStorage.setItem(key(type), JSON.stringify({ time: Date.now(), rows: data }));
  } catch {
    localStorage.removeItem(key(type));
  }
}
