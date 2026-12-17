'use client';

import Link from 'next/link';
import { Printer, Phone, Mail, MapPin, Globe } from 'lucide-react';
import { env } from '@/lib/env';

export default function Footer() {
  return (
    <footer className="w-full text-white mt-auto pt-12 pb-safe border-t border-white/10" style={{ backgroundColor: 'var(--color-primary)' }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          {/* Brand */}
          <div className="col-span-1 md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                <Printer size={18} className="text-[#9AD872]" />
              </div>
              <span
                className="text-2xl font-black tracking-tighter uppercase"
                style={{ fontFamily: 'var(--font-outfit)' }}
              >
                SmartPrint
              </span>
            </div>
            <p className="text-white/60 text-sm leading-relaxed max-w-sm">
              QR স্ক্যান করে ছবি ও ডকুমেন্ট প্রিন্ট করুন — পাসপোর্ট ছবি, CV, ফাইল, সব এক জায়গায়।
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-4">
            <h3 className="text-xs font-black uppercase tracking-widest text-white/40">যোগাযোগ</h3>
            <ul className="space-y-3">
              {env.SUPPORT_PHONE && (
                <li>
                  <a href={`tel:${env.SUPPORT_PHONE}`} className="flex min-h-12 items-center gap-2 text-sm text-white/90 hover:text-[#9AD872] transition-colors">
                    <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Phone size={12} /></div>
                    <span className="font-bold">{env.SUPPORT_PHONE}</span>
                  </a>
                </li>
              )}
              {env.SUPPORT_EMAIL && (
                <li>
                  <a href={`mailto:${env.SUPPORT_EMAIL}`} className="flex min-h-12 items-center gap-2 text-sm text-white/90 hover:text-[#9AD872] transition-colors">
                    <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Mail size={12} /></div>
                    <span className="font-bold">{env.SUPPORT_EMAIL}</span>
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* Location */}
          <div className="space-y-4">
            <h3 className="text-xs font-black uppercase tracking-widest text-white/40">ঠিকানা</h3>
            <div className="flex items-start gap-2 text-sm text-white/80">
              <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center mt-0.5"><MapPin size={12} /></div>
              <p className="font-bold leading-tight">ঢাকা, বাংলাদেশ</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-white/80">
              <div className="w-6 h-6 rounded-md bg-white/10 flex items-center justify-center"><Globe size={12} /></div>
              <span className="font-bold">সবসময় সেবা</span>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 pb-8">
          <p className="text-[10px] font-black uppercase tracking-widest text-white/30">
            © {new Date().getFullYear()} SmartPrint
          </p>
          <div className="flex items-center gap-6">
            <Link href="/admin/login" className="text-[10px] font-black uppercase tracking-widest text-[var(--color-accent)] cursor-pointer hover:text-white transition-colors">অ্যাডমিন</Link>
            <span className="text-[10px] font-black uppercase tracking-widest text-white/30 cursor-pointer hover:text-white transition-colors">Terms</span>
            <span className="text-[10px] font-black uppercase tracking-widest text-white/30 cursor-pointer hover:text-white transition-colors">Privacy</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
