import type { Metadata } from 'next';
import { env } from './env';

/** Title, description and canonical address of a public page. Without a
 *  known site address there is no canonical, never one on localhost. */
export function pageMeta(path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    ...(env.APP_URL ? { alternates: { canonical: `${env.APP_URL}${path}` } } : {}),
  };
}
