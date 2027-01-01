'use client';

import { useEffect, useState } from 'react';
import TouchUpModal from '@/components/studio/TouchUpModal';
import { apiClient } from '@/lib/apiClient';
import type { ReviewJob } from '@/lib/adminApi';

/** The single finished picture of a job. A sheet is never edited: the shop PC
 *  builds it again from the picture saved here. */
export const touchUpSource = (job: ReviewJob): string | null =>
  job.bgRemoved ? job.processedUrl : job.originalUrl;

function plainColor(hex: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = hex;
    context.fillRect(0, 0, 8, 8);
  }
  return canvas.toDataURL('image/png');
}

/** Opens the brush editor on a held job and saves the result back to it. */
export default function ReviewTouchUp({
  job, onClose, onSaved, onError,
}: {
  job: ReviewJob;
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const source = touchUpSource(job) as string;
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => setSize({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => {
      onError('ছবিটি খোলা গেল না। তালিকা রিফ্রেশ করে আবার চেষ্টা করুন।');
      onClose();
    };
    image.src = source;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
    // The signed link changes on every reload; open the picture once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  const save = async (picture: Blob) => {
    const form = new FormData();
    form.append('image', new File([picture], 'touch-up.jpg', { type: 'image/jpeg' }));
    try {
      await apiClient.post(`/v1/photo-studio/review/${job.id}/touch-up`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  if (!size) return <p role="status" className="fixed inset-x-0 top-4 z-50 text-center font-semibold">ছবি খোলা হচ্ছে…</p>;

  return (
    <TouchUpModal
      isOpen
      onClose={onClose}
      foregroundRgbaUrl={source}
      backdropUrl={plainColor(job.bgColor)}
      originalCropUrl={job.restoreUrl}
      needsReview
      removedAreaPct={0}
      removedMaxBlobPx={0}
      reviewReasons={[]}
      width={size.width}
      height={size.height}
      onApply={(picture, url) => {
        URL.revokeObjectURL(url);
        void save(picture);
      }}
    />
  );
}
