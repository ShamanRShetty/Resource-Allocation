import { confirmAction } from '@/components/ui/feed_back';
export function confirmFaceConsent() {
  return confirmAction(
    'Has the representative agreed to this optional face capture for identity verification? If they decline, cancel and use manual review.',
    'Consent confirmed'
  );
}
