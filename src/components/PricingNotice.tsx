'use client';

/** Honest price state: while the server price table loads or fails,
 *  say so — never show a guessed/stale price. */
export default function PricingNotice({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: boolean;
  retry: () => void;
}) {
  if (loading) {
    return (
      <p role="status" className="rounded-2xl bg-white/70 p-3 text-sm font-bold">
        সার্ভার থেকে দাম লোড হচ্ছে…
      </p>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-2xl bg-red-100 p-3 text-sm font-bold text-red-800">
        দাম জানা যাচ্ছে না। ভুল দাম দেখানোর চেয়ে অপেক্ষা করা ভালো — ইন্টারনেট দেখে আবার চেষ্টা করুন।
        <button
          type="button"
          onClick={retry}
          className="ml-2 min-h-12 rounded-xl bg-white px-4 font-black text-red-800 underline"
        >
          আবার চেষ্টা করুন
        </button>
      </div>
    );
  }
  return null;
}
