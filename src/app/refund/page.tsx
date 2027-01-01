import { pageMeta } from '@/lib/pageMeta';
import LegalPage, { LegalSection } from '@/components/LegalPage';

export const metadata = pageMeta(
  '/refund',
  'টাকা ফেরত ও আবার প্রিন্ট',
  'প্রিন্ট ভুল হলে কীভাবে ফ্রি আবার প্রিন্ট বা টাকা ফেরত পাবেন।',
);

export default function RefundPage() {
  return (
    <LegalPage
      title="টাকা ফেরত ও আবার প্রিন্ট"
      intro="প্রিন্ট আমাদের বা দোকানের ভুলে খারাপ হলে আবার প্রিন্ট ফ্রি। আবার প্রিন্ট দেওয়া না গেলে টাকা ফেরত।"
      otherHref="/terms"
      otherLabel="শর্তাবলি পড়ুন"
    >
      <LegalSection title="কখন ফ্রি আবার প্রিন্ট বা টাকা ফেরত পাবেন">
        <ul className="list-disc space-y-1 pl-5">
          <li>টাকা দেওয়ার পরও প্রিন্ট পাননি</li>
          <li>প্রিন্ট ঝাপসা, দাগ পড়া বা কাটা</li>
          <li>অর্ডারের চেয়ে পৃষ্ঠা বা কপি কম</li>
          <li>যে মাপ বেছেছিলেন তার চেয়ে আলাদা মাপ</li>
          <li>একই অর্ডারে দুবার টাকা কেটেছে</li>
        </ul>
      </LegalSection>
      <LegalSection title="কখন পাবেন না">
        <ul className="list-disc space-y-1 pl-5">
          <li>আপনার দেওয়া ফাইলেই ভুল ছিল, আর প্রিভিউতে সেটি দেখা গেছে</li>
          <li>ফাইলের ছবি আগে থেকেই ঝাপসা ছিল</li>
          <li>ঠিকমতো প্রিন্ট হওয়ার পর মত বদলেছেন</li>
        </ul>
      </LegalSection>
      <LegalSection title="কীভাবে জানাবেন">
        <p>অর্ডারের পেজ খুলে “প্রিন্টে সমস্যা? জানান” চাপুন, অথবা কাউন্টারে অর্ডার নম্বর বলুন। সম্ভব হলে দোকান ছাড়ার আগেই জানান, না হলে ৭ দিনের মধ্যে।</p>
      </LegalSection>
      <LegalSection title="টাকা কীভাবে ফেরত আসে">
        <p>নগদে দিলে দোকান থেকেই নগদে ফেরত। অনলাইনে দিলে যে মাধ্যমে দিয়েছেন সেখানেই ফেরত যায়; অনুমোদনের পর সাধারণত ৭ থেকে ১০ কর্মদিবস লাগে, সময়টা পেমেন্ট কোম্পানির ওপর নির্ভর করে।</p>
      </LegalSection>
    </LegalPage>
  );
}
