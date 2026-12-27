'use client';

import React, { useState, useMemo } from 'react';
import {
  User,
  Phone,
  Layers,
  Camera,
  Palette,
  FileText,
} from 'lucide-react';
import JobCard, { UnifiedJobItem, templateJobItem } from './JobCard';

interface RawJob {
  id: string;
  token?: string;
  orderId?: string | null;
  status?: string;
  printStatus?: string;
  serviceType?: string;
  createdAt: string;
  totalAmount?: number;
  reprintCount?: number;
  thumbnailPath?: string | null;
  outputFilePath?: string | null;
  kioskId?: string;
  photoType?: string;
  paperType?: string;
  copyCount?: number;
  templateId?: string;
  docType?: string;
  fileName?: string;
  templateTitle?: string;
  templateCategory?: string;
}

export interface CustomerData {
  id: string;
  name?: string | null;
  phone: string;
  maskedPhone?: string;
  totalJobs?: number;
  photoJobs?: RawJob[];
  designJobs?: RawJob[];
  documentJobs?: RawJob[];
  templateJobs?: RawJob[];
  orders?: RawJob[];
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
    const studioOrderIds = new Set<string>();

    (customer.photoJobs || []).forEach((j) => {
      if (j.orderId) studioOrderIds.add(j.orderId);
      list.push({
        id: j.id,
        token: j.token || '',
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
      if (j.orderId) studioOrderIds.add(j.orderId);
      list.push({
        id: j.id,
        token: j.token || '',
        type: 'design',
        serviceType: 'DESIGN_STUDIO',
        designType: j.serviceType,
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
      if (j.orderId) studioOrderIds.add(j.orderId);
      list.push({
        id: j.id,
        token: j.token || '',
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

    (customer.templateJobs || []).forEach((j) => {
      if (j.orderId) studioOrderIds.add(j.orderId);
      list.push(templateJobItem(j));
    });

    (customer.orders || []).forEach((o) => {
      // Avoid duplicate if this order was tied to one of the studio jobs.
      // Backend ServiceType is GENERAL_PRINT (DIRECT_PRINT never existed,
      // so general print orders never showed in history).
      const exists = studioOrderIds.has(o.id);
      if (!exists && (o.serviceType === 'GENERAL_PRINT' || o.serviceType === 'DIRECT_PRINT' || !o.serviceType)) {
        list.push({
          id: o.id,
          token: o.token || '',
          type: 'print',
          serviceType: 'GENERAL_PRINT',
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
        (job.docType && job.docType.toLowerCase().includes(searchFilter.toLowerCase())) ||
        (job.title && job.title.toLowerCase().includes(searchFilter.toLowerCase()));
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
      <div className="glass-card p-6 mb-5 border-ink-200 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center text-2xl font-semibold text-white shadow-lg">
              {customer.name ? customer.name.charAt(0).toUpperCase() : <User className="w-7 h-7" />}
            </div>
            <div>
              <div className="text-lg font-semibold text-text-dark flex items-center gap-2">
                <span>{customer.name || 'সম্মানিত কাস্টমার'}</span>
              </div>
              <div className="text-primary-dark text-xs sm:text-sm font-mono font-bold flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3.5 h-3.5" />
                <span>{customer.maskedPhone || customer.phone}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-2xl border border-ink-200 self-start sm:self-auto shadow-sm">
            <Layers className="w-4 h-4 text-primary-dark" />
            <div className="text-xs">
              <span className="text-text-dark font-bold text-text-dark/75">সর্বমোট কাজ: </span>
              <span className="font-semibold text-primary-dark font-mono text-sm">{allJobs.length}টি</span>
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
            aria-pressed={activeFilter === 'all'}
            className={`flex min-h-12 items-center px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
              activeFilter === 'all'
                ? 'bg-primary text-white shadow-md '
                : 'bg-white text-text-dark/70 hover:bg-white border border-ink-200'
            }`}
          >
            সব ({counts.all})
          </button>
          <button
            onClick={() => setActiveFilter('photo')}
            aria-pressed={activeFilter === 'photo'}
            className={`flex min-h-12 items-center px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'photo'
                ? 'bg-primary text-white shadow-md '
                : 'bg-white text-text-dark/70 hover:bg-white border border-ink-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>ফটো ({counts.photo})</span>
          </button>
          <button
            onClick={() => setActiveFilter('design')}
            aria-pressed={activeFilter === 'design'}
            className={`flex min-h-12 items-center px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'design'
                ? 'bg-accent text-text-dark shadow-md '
                : 'bg-white text-text-dark/70 hover:bg-white border border-ink-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>ডিজাইন ({counts.design})</span>
          </button>
          <button
            onClick={() => setActiveFilter('document')}
            aria-pressed={activeFilter === 'document'}
            className={`flex min-h-12 items-center px-4 rounded-xl text-sm font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'document'
                ? 'bg-primary text-white shadow-md '
                : 'bg-white text-text-dark/70 hover:bg-white border border-ink-200'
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
              placeholder="টোকেন দিয়ে খুঁজুন" aria-label="টোকেন দিয়ে খুঁজুন"
              className="input-field w-full sm:w-52"
            />
          </div>
        )}
      </div>

      {/* Jobs List */}
      {filteredJobs.length === 0 ? (
        <div className="glass-card p-8 text-center text-text-dark/75">
          <p className="text-base font-bold">কোনো কাজ পাওয়া যায়নি।</p>
          {activeFilter !== 'all' && (
            <button
              onClick={() => setActiveFilter('all')}
              className="btn-ghost mt-3 text-sm"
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
