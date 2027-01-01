/**
 * The backend words most refusals in English. These are the ones a
 * customer or a shop admin can actually meet, in the app's language.
 * Matching is exact; anything not listed is shown as the server sent it.
 */
const BN: Record<string, string> = {
  // Admin sign-in and account
  'Invalid email or password.': 'ইমেইল বা পাসওয়ার্ড ভুল।',
  'Account pending administrator approval': 'আপনার অ্যাকাউন্ট এখনো অনুমোদিত হয়নি।',
  'This email is already registered.': 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।',
  'Current password is wrong.': 'বর্তমান পাসওয়ার্ড ভুল।',
  'Reset link has expired. Ask for a new one.': 'লিংকের মেয়াদ শেষ। নতুন লিংক চান।',
  'Reset link is invalid or already used.': 'লিংকটি ভুল, অথবা আগেই ব্যবহার করা হয়েছে।',
  'Reset token is required.': 'লিংকটি অসম্পূর্ণ। ইমেইলের পুরো লিংকটি খুলুন।',
  'ThrottlerException: Too Many Requests': 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  // Phone code
  'Wrong OTP': 'কোডটি মেলেনি।',
  'OTP expired; request a new one': 'কোডের মেয়াদ শেষ। নতুন কোড নিন।',
  'Too many OTP attempts': 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিন।',
  'OTP already sent; wait 60 seconds': 'কোড পাঠানো হয়েছে। আবার চাইতে ৬০ সেকেন্ড অপেক্ষা করুন।',
  'SMS sending failed': 'SMS পাঠানো যায়নি। আবার চেষ্টা করুন।',
  // Orders, files and shops
  'Uploaded file is too large': 'ফাইলটি অনেক বড়।',
  'Only JPG, PNG, WEBP, BMP or HEIC/HEIF images are accepted': 'শুধু JPG, PNG, WEBP, BMP বা HEIC ছবি দেওয়া যাবে।',
  'Only a JPG or PNG picture is accepted': 'শুধু JPG বা PNG ছবি দেওয়া যাবে।',
  'This service is locked for this shop by the admin. Please ask the shop counter.': 'এই দোকানে এই সেবা এখন বন্ধ আছে। দোকানে বলুন।',
  'This shop has been closed. Please use another shop.': 'এই দোকানটি বন্ধ হয়ে গেছে। অন্য দোকান ব্যবহার করুন।',
  'This shop has been closed.': 'এই দোকানটি বন্ধ হয়ে গেছে।',
  'Kiosk not found': 'দোকানটি পাওয়া যায়নি।',
  'Order not found': 'অর্ডারটি পাওয়া যায়নি।',
  'Order is already paid': 'এই অর্ডারের টাকা আগেই দেওয়া হয়েছে।',
  'Order already paid': 'এই অর্ডারের টাকা আগেই দেওয়া হয়েছে।',
  'Payment not completed': 'পেমেন্ট সম্পন্ন হয়নি।',
  'Shop prices are loading slowly, please retry': 'দোকানের দাম আসতে দেরি হচ্ছে। আবার চেষ্টা করুন।',
  'Order service is temporarily unavailable; please retry': 'এখন অর্ডার নেওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।',
  'The original request is still being processed; retry shortly': 'আগের অনুরোধটি এখনো চলছে। একটু পরে আবার দেখুন।',
  'File not found': 'ফাইলটি পাওয়া যায়নি।',
  'Invalid or expired download link': 'ডাউনলোড লিংকের মেয়াদ শেষ।',
  'Internal server error': 'সার্ভারে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।',
};

export function localServerMessage(message: string): string {
  return BN[message] ?? message;
}
