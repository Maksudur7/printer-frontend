'use client';

import JobResultCard, { type JobResultProps } from '@/components/JobResultCard';

export default function PhotoJobResult(props: JobResultProps) {
  return <JobResultCard variant="photo" {...props} />;
}
