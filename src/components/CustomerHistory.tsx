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
      <div className="bg-gradient-to-r from-blue-900/60 via-indigo-900/50 to-purple-900/60 rounded-3xl p-5 mb-5 border border-blue-500/30 shadow-xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-2xl font-black text-white shadow-lg shadow-blue-600/30">
              {customer.name ? customer.name.charAt(0).toUpperCase() : <User className="w-7 h-7" />}
            </div>
            <div>
              <div className="text-lg font-bold text-white flex items-center gap-2">
                <span>{customer.name || 'সম্মানিত কাস্টমার'}</span>
              </div>
              <div className="text-blue-300 text-xs sm:text-sm font-mono flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3.5 h-3.5" />
                <span>{customer.maskedPhone || customer.phone}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-black/30 backdrop-blur-sm px-4 py-2 rounded-2xl border border-white/10 self-start sm:self-auto">
            <Layers className="w-4 h-4 text-blue-400" />
            <div className="text-xs">
              <span className="text-gray-400">সর্বমোট কাজ: </span>
              <span className="font-bold text-white font-mono text-sm">{allJobs.length}টি</span>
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
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'
            }`}
          >
            সব ({counts.all})
          </button>
          <button
            onClick={() => setActiveFilter('photo')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'photo'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>ফটো ({counts.photo})</span>
          </button>
          <button
            onClick={() => setActiveFilter('design')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'design'
                ? 'bg-orange-600 text-white shadow-md shadow-orange-600/20'
                : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>ডিজাইন ({counts.design})</span>
          </button>
          <button
            onClick={() => setActiveFilter('document')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
              activeFilter === 'document'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'bg-gray-800/80 text-gray-300 hover:bg-gray-700'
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
              className="w-full sm:w-44 bg-gray-900 border border-gray-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}
      </div>

      {/* Jobs List */}
      {filteredJobs.length === 0 ? (
        <div className="bg-gray-900/60 rounded-2xl p-8 text-center border border-gray-800 text-gray-400">
          <p className="text-sm font-medium">কোনো কাজের রেকর্ড পাওয়া যায়নি।</p>
          {activeFilter !== 'all' && (
            <button
              onClick={() => setActiveFilter('all')}
              className="mt-2 text-xs text-blue-400 font-bold hover:underline"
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
