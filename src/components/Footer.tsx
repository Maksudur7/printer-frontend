'use client';

import Link from 'next/link';
import { Printer, Phone, Mail, MapPin, Globe } from 'lucide-react';
import { env } from '@/lib/env';

export default function Footer() {
  return (
    <footer className="w-full bg-primary text-white mt-auto pt-12 pb-safe border-t border-white/10" >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          {/* Brand */}
          <div className="col-span-1 md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                <Printer size={18} className="text-secondary" />
              </div>
              <span
                className="text-2xl font-semibold tracking-tighter"
                style={{ fontFamily: 'var(--font-outfit)' }}
              >
                SmartPrint
              </span>
            </div>
            <p className="text-white/85 text-sm leading-relaxed max-w-sm">
              QR স্ক্যান করে ছবি ও ডকুমেন্ট প্রিন্ট করুন — পাসপোর্ট ছবি, CV, ফাইল, সব এক জায়গায়।
            </p>
          </div>

          {/* Quick Links */}
          {(env.SUPPORT_PHONE || env.SUPPORT_EMAIL) && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white">যোগাযোগ</h3>
            <ul className="space-y-3">
              {env.SUPPORT_PHONE && (
                <li>
                  <a href={`tel:${env.SUPPORT_PHONE}`} className="flex min-h-12 items-center gap-2 text-sm text-white/90 hover:text-secondary transition-colors">
                    <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Phone size={12} /></div>
                    <span className="font-bold">{env.SUPPORT_PHONE}</span>
                  </a>
                </li>
              )}
              {env.SUPPORT_EMAIL && (
                <li>
                  <a href={`mailto:${env.SUPPORT_EMAIL}`} className="flex min-h-12 items-center gap-2 text-sm text-white/90 hover:text-secondary transition-colors">
                    <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Mail size={12} /></div>
                    <span className="font-bold">{env.SUPPORT_EMAIL}</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
          )}

          {/* Location */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white">ঠিকানা</h3>
            <div className="flex items-start gap-2 text-sm text-white/90">
              <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center mt-0.5"><MapPin size={12} /></div>
              <p className="font-bold leading-tight">বাংলাদেশ</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-white/90">
              <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Globe size={12} /></div>
              <span className="font-bold">দোকানের খোলার সময় অনুযায়ী সেবা</span>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 pb-8">
          <p className="text-xs font-semibold text-white/85">
            © {new Date().getFullYear()} SmartPrint
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6">
            <Link href="/for-shops" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">দোকানদারদের জন্য</Link>
            <Link href="/contact" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">যোগাযোগ</Link>
            <Link href="/refund" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">টাকা ফেরত</Link>
            <Link href="/terms" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">শর্তাবলি</Link>
            <Link href="/privacy" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">গোপনীয়তা</Link>
            <Link href="/admin/login" className="flex min-h-12 items-center px-2 text-sm font-bold text-white/90 underline-offset-4 hover:underline">অ্যাডমিন লগইন</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
