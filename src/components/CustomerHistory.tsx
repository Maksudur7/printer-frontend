'use client';

import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  User,
  Phone,
  Layers,
  Camera,
  Palette,
  FileText,
  Printer,
  Calendar,
  Filter,
} from 'lucide-react';
import JobCard, { UnifiedJobItem } from './JobCard';

export interface CustomerData {
  id: string;
  name?: string | null;
  phone: string;
  maskedPhone?: string;
  totalJobs?: number;
  photoJobs?: any[];
  designJobs?: any[];
  documentJobs?: any[];
  orders?: any[];
}

interface CustomerHistoryProps {
  customer: CustomerData;
  kioskId?: string | null;
}

export default function CustomerHistory({ customer, kioskId }: CustomerHistoryProps) {
  const [activeFilter, setActiveFilter] = useState<'all' | 'photo' | 'design' | 'document' | 'print'>(
    'all'
  );
  const [searchFilter, setSearchFilter] = useState('');

  // Normalize and merge all jobs into one unified chronologically sorted list
  const allJobs: UnifiedJobItem[] = useMemo(() => {
    const list: UnifiedJobItem[] = [];

    (customer.photoJobs || []).forEach((j) => {
      list.push({
        id: j.id,
        token: j.token,
        type: 'photo',
        serviceType: 'PHOTO_STUDIO',
        status: j.status || 'COMPLETED',
        createdAt: j.createdAt,
        totalAmount: j.totalAmount,
        reprintCount: j.reprintCount || 0,
        thumbnailPath: j.thumbnailPath,
        outputFilePath: j.outputFilePath,
        kioskId: j.kioskId,
        photoType: j.photoType,
        paperType: j.paperType,
        copyCount: j.copyCount,
      });
    });

    (customer.designJobs || []).forEach((j) => {
      list.push({
        id: j.id,
        token: j.token,
        type: 'design',
        serviceType: 'DESIGN_STUDIO',
        status: j.status || 'COMPLETED',
        createdAt: j.createdAt,
        totalAmount: j.totalAmount,
        reprintCount: j.reprintCount || 0,
        thumbnailPath: j.thumbnailPath,
        outputFilePath: j.outputFilePath,
        kioskId: j.kioskId,
        templateId: j.templateId,
        copyCount: j.copyCount,
      });
    });

    (customer.documentJobs || []).forEach((j) => {
      list.push({
        id: j.id,
        token: j.token,
        type: 'document',
        serviceType: 'DOCUMENT_SERVICE',
        status: j.status || 'COMPLETED',
        createdAt: j.createdAt,
        totalAmount: j.totalAmount,
        reprintCount: j.reprintCount || 0,
        outputFilePath: j.outputFilePath,
        kioskId: j.kioskId,
        docType: j.docType,
        copyCount: j.copyCount,
      });
    });

    (customer.orders || []).forEach((o) => {
      // Avoid duplicate if this order was tied to one of the studio jobs
      const exists = list.some((l) => l.id === o.id || l.token === o.id);
      if (!exists && o.serviceType === 'DIRECT_PRINT') {
        list.push({
          id: o.id,
          token: o.id,
          type: 'print',
          serviceType: 'DIRECT_PRINT',
          status: o.printStatus || 'COMPLETED',
          createdAt: o.createdAt,
          totalAmount: o.totalAmount,
          fileName: o.fileName,
          copyCount: o.copyCount,
          kioskId: o.kioskId,
        });
      }
    });

    return list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [customer]);

  const filteredJobs = useMemo(() => {
    return allJobs.filter((job) => {
      const matchesType = activeFilter === 'all' || job.type === activeFilter;
      const matchesQuery =
        !searchFilter ||
        job.token.toLowerCase().includes(searchFilter.toLowerCase()) ||
        (job.photoType && job.photoType.toLowerCase().includes(searchFilter.toLowerCase())) ||
        (job.docType && job.docType.toLowerCase().includes(searchFilter.toLowerCase()));
      return matchesType && matchesQuery;
    });
  }, [allJobs, activeFilter, searchFilter]);

  const counts = useMemo(() => {
    return {
      all: allJobs.length,
      photo: allJobs.filter((j) => j.type === 'photo').length,
      design: allJobs.filter((j) => j.type === 'design').length,
      document: allJobs.filter((j) => j.type === 'document').length,
      print: allJobs.filter((j) => j.type === 'print').length,
    };
  }, [allJobs]);

  return (
    <div className="w-full">
      {/* Customer Profile Banner */}
      <div className="glass-card p-6 mb-5 border-white/80 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center text-2xl font-black text-white shadow-lg shadow-green-900/10">
              {customer.name ? customer.name.charAt(0).toUpperCase() : <User className="w-7 h-7" />}
            </div>
            <div>
              <div className="text-lg font-black text-[var(--color-text-dark)] flex items-center gap-2">
                <span>{customer.name || 'সম্মানিত কাস্টমার'}</span>
              </div>
              <div className="text-[var(--color-primary)] text-xs sm:text-sm font-mono font-bold flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3.5 h-3.5" />
                <span>{customer.maskedPhone || customer.phone}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white/60 backdrop-blur-sm px-4 py-2 rounded-2xl border border-white/70 self-start sm:self-auto shadow-sm">
            <Layers className="w-4 h-4 text-[var(--color-primary)]" />
            <div className="text-xs">
              <span className="text-[var(--color-text-dark)] opacity-60 font-bold">সর্বমোট কাজ: </span>
              <span className="font-black text-[var(--color-primary)] font-mono text-sm">{allJobs.length}টি</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Quick Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
        {/* Service Type Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeFilter === 'all'
                ? 'bg-[var(--color-primary)] text-white shadow-md shadow-green-900/10'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white border border-white/70'
            }`}
          >
            সব ({counts.all})
          </button>
          <button
            onClick={() => setActiveFilter('photo')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'photo'
                ? 'bg-[var(--color-primary)] text-white shadow-md shadow-green-900/10'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white border border-white/70'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>ফটো ({counts.photo})</span>
          </button>
          <button
            onClick={() => setActiveFilter('design')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'design'
                ? 'bg-[var(--color-accent)] text-white shadow-md shadow-orange-900/10'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white border border-white/70'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>ডিজাইন ({counts.design})</span>
          </button>
          <button
            onClick={() => setActiveFilter('document')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'document'
                ? 'bg-[var(--color-primary)] text-white shadow-md shadow-green-900/10'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white border border-white/70'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>ডকুমেন্ট ({counts.document})</span>
          </button>
        </div>

        {/* Filter Input */}
        {allJobs.length > 5 && (
          <div className="relative">
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="টোকেন দিয়ে ফিল্টার..."
              className="w-full sm:w-44 bg-white/70 border border-white/80 rounded-xl px-3 py-1.5 text-xs text-[var(--color-text-dark)] placeholder-[var(--color-text-dark)]/40 focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
        )}
      </div>

      {/* Jobs List */}
      {filteredJobs.length === 0 ? (
        <div className="glass-card p-8 text-center text-[var(--color-text-dark)]/60">
          <p className="text-sm font-bold">কোনো কাজের রেকর্ড পাওয়া যায়নি।</p>
          {activeFilter !== 'all' && (
            <button
              onClick={() => setActiveFilter('all')}
              className="mt-2 text-xs text-[var(--color-primary)] font-black hover:underline"
            >
              সব রেকর্ড দেখুন
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} kioskId={kioskId} />
          ))}
        </div>
      )}
    </div>
  );
}
