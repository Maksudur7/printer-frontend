'use client';

import { Suspense } from 'react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { TemplateGallery } from '@/components/gallery/TemplateGallery';

export default function DocumentGalleryPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="টেমপ্লেট লোড হচ্ছে…" />}>
      <TemplateGallery scope="documents" />
    </Suspense>
  );
}
