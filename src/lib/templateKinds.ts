import {
  BookOpen, BriefcaseBusiness, CalendarDays, Contact, CreditCard, FileUser, Flag, GraduationCap,
  HeartHandshake, House, IdCard, Landmark, Megaphone, ReceiptText, ScrollText, MailOpen, type LucideIcon,
} from 'lucide-react';

/** What people come in for, in their words. The ids are the server's
 *  (Printer-backend template-kinds.ts), which also picks the six designs. */
export interface TemplateKind { id: string; label: string; icon: LucideIcon }

export const TEMPLATE_KINDS: Record<'design' | 'documents', TemplateKind[]> = {
  documents: [
    { id: 'cv', label: 'সিভি', icon: FileUser },
    { id: 'job-application', label: 'চাকরির আবেদন', icon: BriefcaseBusiness },
    { id: 'leave', label: 'ছুটির আবেদন', icon: CalendarDays },
    { id: 'school', label: 'স্কুল-কলেজের আবেদন', icon: GraduationCap },
    { id: 'papers', label: 'NID, জন্ম নিবন্ধন, পাসপোর্ট', icon: IdCard },
    { id: 'bank', label: 'ব্যাংকের আবেদন', icon: Landmark },
    { id: 'biodata', label: 'বিয়ের বায়োডাটা', icon: HeartHandshake },
    { id: 'rent', label: 'ভাড়ার চুক্তি', icon: House },
  ],
  design: [
    { id: 'visiting-card', label: 'ভিজিটিং কার্ড', icon: Contact },
    { id: 'student-id', label: 'ছাত্র আইডি কার্ড', icon: BookOpen },
    { id: 'office-id', label: 'অফিস আইডি কার্ড', icon: CreditCard },
    { id: 'wedding', label: 'বিয়ের দাওয়াত', icon: MailOpen },
    { id: 'cash-memo', label: 'ক্যাশ মেমো', icon: ReceiptText },
    { id: 'certificate', label: 'সার্টিফিকেট', icon: ScrollText },
    { id: 'leaflet', label: 'লিফলেট ও পোস্টার', icon: Megaphone },
    { id: 'banner', label: 'ব্যানার', icon: Flag },
  ],
};
