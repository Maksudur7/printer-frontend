'use client';

import JobResultCard, { type JobResultProps } from '@/components/JobResultCard';

export default function DesignJobResult(props: JobResultProps) {
  return <JobResultCard variant="design" {...props} />;
}
