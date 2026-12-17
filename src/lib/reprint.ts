/**
 * Shared handling for POST /v1/search/reprint responses.
 *
 * The backend creates a NEW unpaid order for a reprint and returns
 * { requiresPayment: true, orderId, totalAmount } — nothing is queued
 * or printed until that order is paid. The UI must therefore route to
 * checkout instead of claiming the job was sent to the print queue.
 * "Queued" may only be claimed when the backend says the job was
 * actually dispatched/paid.
 */
export interface ReprintResponse {
  requiresPayment?: boolean;
  orderId?: string;
  totalAmount?: number;
  dispatched?: boolean;
  queued?: boolean;
  printStatus?: string;
  paymentStatus?: string;
  message?: string;
}

export interface ReprintOutcome {
  /** Set when the customer must pay first: route here immediately. */
  checkoutPath: string | null;
  feedback: { type: 'success' | 'error'; message: string };
}

export function interpretReprintResponse(
  data: ReprintResponse | null | undefined,
  token: string,
): ReprintOutcome {
  if (data?.requiresPayment) {
    if (data.orderId) {
      return {
        checkoutPath: `/checkout?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(token)}`,
        feedback: {
          type: 'success',
          message:
            '💳 রিপ্রিন্ট অর্ডার তৈরি হয়েছে — পেমেন্ট সম্পন্ন করলেই প্রিন্ট হবে। পেমেন্ট পেজে নিয়ে যাচ্ছি…',
        },
      };
    }
    return {
      checkoutPath: null,
      feedback: {
        type: 'error',
        message: '❌ রিপ্রিন্টের জন্য পেমেন্ট প্রয়োজন, কিন্তু অর্ডার তৈরি হয়নি। আবার চেষ্টা করুন।',
      },
    };
  }

  const dispatched =
    data?.dispatched === true ||
    data?.queued === true ||
    data?.printStatus === 'QUEUED' ||
    data?.printStatus === 'PRINTING' ||
    data?.paymentStatus === 'COMPLETED';
  if (dispatched) {
    return {
      checkoutPath: null,
      feedback: {
        type: 'success',
        message: `✅ টোকেন ${token} সফলভাবে আবার প্রিন্ট কিউতে পাঠানো হয়েছে!`,
      },
    };
  }

  // Unknown state: do not claim it queued/printed.
  return {
    checkoutPath: null,
    feedback: {
      type: 'success',
      message: 'রিপ্রিন্ট অনুরোধ জমা হয়েছে। টোকেন দিয়ে অবস্থা যাচাই করুন।',
    },
  };
}
