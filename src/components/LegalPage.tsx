import type { ReactNode } from 'react';
import Link from 'next/link';
import { env } from '@/lib/env';
import { BackLink } from './ui';

/**
 * Shared shell for /terms and /privacy so the two pages cannot drift
 * apart in layout, retention wording, or support contact. The
 * retention periods below are the same ones the admin backup/cleanup
 * screen enforces: originals 7 days, processed photos 30 days,
 * design/document files 90 days.
 */
export function RetentionTable() {
  const rows: Array<[string, string, string]> = [
    ['আপনার দেওয়া মূল ছবি / ফাইল', '৭ দিন', 'প্রিন্ট ও সমস্যা সমাধানের জন্য'],
    ['তৈরি করা (প্রসেস করা) ছবি', '৩০ দিন', 'টোকেন দিয়ে আবার প্রিন্ট নেওয়ার জন্য'],
    ['ডিজাইন ও ডকুমেন্ট (CV, দলিল ইত্যাদি)', '৯০ দিন', 'টোকেন দিয়ে আবার প্রিন্ট নেওয়ার জন্য'],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b-2 border-primary/30">
            <th scope="col" className="py-2 pr-3 font-semibold">কী রাখা হয়</th>
            <th scope="col" className="py-2 pr-3 font-semibold">কতদিন</th>
            <th scope="col" className="py-2 font-semibold">কেন</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([what, howLong, why]) => (
            <tr key={what} className="border-b border-primary/10 align-top">
              <td className="py-2 pr-3 font-bold">{what}</td>
              <td className="py-2 pr-3 font-semibold text-primary-dark">{howLong}</td>
              <td className="py-2">{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm">
        মেয়াদ শেষ হলে ফাইলগুলো নিয়মিত পরিষ্কার (ক্লিনআপ) প্রক্রিয়ায় মুছে
        ফেলা হয়। মেয়াদের আগেই মুছে ফেলতে চাইলে নিচের যোগাযোগে বা দোকানে
        জানান — টোকেন নম্বরটি বললে খুঁজে পাওয়া সহজ হবে।
      </p>
    </div>
  );
}

/** Support contact from env only; renders nothing when unset, so a
 *  fake number can never appear. */
export function SupportContact({ forShops = false }: { forShops?: boolean }) {
  if (!env.SUPPORT_PHONE && !env.SUPPORT_EMAIL) {
    // A shop owner has no counter to ask at.
    if (forShops) return null;
    return (
      <p>
        সহায়তার জন্য যে দোকান থেকে প্রিন্ট করছেন, সেখানকার অপারেটরকে বলুন —
        আপনার টোকেন নম্বরটি সঙ্গে রাখুন।
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {env.SUPPORT_PHONE && (
        <li>
          ফোন:{' '}
          <a href={`tel:${env.SUPPORT_PHONE}`} className="font-bold text-primary-dark underline underline-offset-2">
            {env.SUPPORT_PHONE}
          </a>
        </li>
      )}
      {env.SUPPORT_EMAIL && (
        <li>
          ইমেইল:{' '}
          <a href={`mailto:${env.SUPPORT_EMAIL}`} className="font-bold text-primary-dark underline underline-offset-2">
            {env.SUPPORT_EMAIL}
          </a>
        </li>
      )}
    </ul>
  );
}

/** Set to true once a lawyer has approved /terms, /privacy and /refund:
 *  the "draft" notice on those pages goes away. */
const LEGAL_REVIEWED = false;

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold text-primary-dark">{title}</h2>
      <div className="mt-2 space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}

export default function LegalPage({
  title,
  intro,
  otherHref,
  otherLabel,
  children,
}: {
  title: string;
  intro: string;
  otherHref: string;
  otherLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <BackLink href="/" />
      <h1 className="mt-4 text-3xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm font-bold text-text-dark/75">
        সর্বশেষ হালনাগাদ: ২৯ ডিসেম্বর ২০২৬
      </p>
      {!LEGAL_REVIEWED && (
        <p className="mt-3 rounded-lg bg-amber-100 p-3 text-sm font-semibold text-amber-900">
          খসড়া: এই লেখা এখনো আইনজীবী যাচাই করেননি।
        </p>
      )}
      <div className="glass-card mt-5 p-5 sm:p-7">
        <p className="leading-relaxed">{intro}</p>
        {children}
        <LegalSection title="যোগাযোগ">
          <SupportContact />
        </LegalSection>
        <p className="mt-8 border-t border-primary/10 pt-4">
          <Link href={otherHref} className="font-bold text-primary-dark underline underline-offset-2">
            {otherLabel}
          </Link>
        </p>
      </div>
    </div>
  );
}
