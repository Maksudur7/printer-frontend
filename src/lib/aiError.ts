/**
 * Customer-facing message for a failed AI photo request.
 *
 * Chosen by HTTP status only: server messages from the AI pipeline are
 * technical English and must not reach the customer. `status` is absent
 * when no response arrived (network drop or client timeout).
 */
export function aiErrorMessage(status?: number): string {
  switch (status) {
    case 400:
    case 415:
      return 'এই ছবিটি পড়া যাচ্ছে না। পরিষ্কার একটি JPG, PNG বা HEIC ছবি দিন।';
    case 413:
      return 'ছবিটি অনেক বড়। ১২ MB-এর কম সাইজের ছবি দিন।';
    case 429:
      return 'এখন অনেকে ছবি তৈরি করছেন। এক মিনিট পরে আবার চেষ্টা করুন।';
    case 503:
      return 'ছবি তৈরির সার্ভিস এখন বন্ধ বা ব্যস্ত। একটু পরে আবার চেষ্টা করুন, বা দোকানের সহায়তা নিন।';
    case 504:
      return 'ছবি তৈরি করতে অনেক বেশি সময় লাগছে। একটু পরে আবার চেষ্টা করুন।';
    case undefined:
      return 'সার্ভারের সাথে সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।';
    default:
      return 'ছবি তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন, বা দোকানের সহায়তা নিন।';
  }
}
