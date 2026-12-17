/** One Bengali label map for every job/order status the backend emits
 *  (PrintStatus, PhotoJobStatus, DesignJobStatus, DocumentJobStatus).
 *  Previously JobCard collapsed everything to সম্পন্ন/প্রক্রিয়াধীন —
 *  hiding FAILED/NEEDS_REVIEW — and JobResultCard had its own partial
 *  map with statuses the backend never sends (PRINTED, READY_TO_PRINT). */
export const JOB_STATUS_LABELS: Record<string, string> = {
  // Order print status
  WAITING_FOR_PAYMENT: 'পেমেন্ট বাকি',
  QUEUED: 'লাইনে আছে',
  PRINTING: 'প্রিন্ট হচ্ছে',
  COMPLETED: 'সম্পন্ন',
  FAILED: 'প্রিন্ট হয়নি',
  // Photo job status
  PROCESSING: 'ছবি তৈরি হচ্ছে',
  NEEDS_REVIEW: 'যাচাই বাকি',
  REJECTED: 'বাতিল হয়েছে',
  READY: 'প্রিন্টের জন্য তৈরি',
  // Design / document job status
  PENDING: 'অপেক্ষায় আছে',
  RENDERING: 'ডিজাইন তৈরি হচ্ছে',
  GENERATING: 'ডকুমেন্ট তৈরি হচ্ছে',
};

export function jobStatusLabel(status?: string | null): string {
  return (status && JOB_STATUS_LABELS[status]) || 'অবস্থা জানা নেই';
}

export function isJobFailed(status?: string | null): boolean {
  return status === 'FAILED' || status === 'REJECTED';
}
