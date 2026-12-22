'use client';

import { Suspense } from 'react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { TemplateGallery } from '@/components/gallery/TemplateGallery';

export default function DesignGalleryPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="ডিজাইন লোড হচ্ছে…" />}>
      <TemplateGallery scope="design" />
    </Suspense>
  );
}
