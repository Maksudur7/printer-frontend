'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Plus, Shirt, Trash2, Undo2, UploadCloud } from 'lucide-react';
import { AdminPage, Badge, Empty, QueryError, Skeleton, btn, field } from '@/components/admin/kit';
import { ConfirmDialog, Modal } from '@/components/admin/Modal';
import { Alert } from '@/components/feedback/Alert';
import {
  deleteSuit, listAllSuits, setSuitActive, suitImageUrl, uploadSuit,
  type NeckPoints, type Suit,
} from '@/lib/suits';
import { toast } from '@/lib/toast';

const STEPS = ['বাঁ পাশের কলার (গলার সাথে যেখানে লাগে)', 'গলার ফাঁকার সবচেয়ে নিচের বিন্দু (টাই-এর গিঁটের উপরে)', 'ডান পাশের কলার'];
const MAX_SIDE = 1600;
// The image service needs this many neck widths of garment below the collar.
const NECK_WIDTHS_BELOW = (900 * 0.78) / 340;
const MIN_NECK_PX = 150;
// The prepared picture is this many neck widths wide, and at least half of its
// bottom edge must be cloth.
const NECK_WIDTHS_ACROSS = 1200 / 340;

interface Picked { blob: Blob; url: string; width: number; height: number; canvas: HTMLCanvasElement }

/** Reads the file, shrinks it, and makes sure the background is transparent. */
async function readCutout(file: File): Promise<Picked> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ব্রাউজার ছবিটি পড়তে পারছে না।');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let clear = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 20) clear += 1;
  if (clear < pixels.length / 4 / 20) {
    throw new Error('ছবির ব্যাকগ্রাউন্ড মোছা নেই। আগে ব্যাকগ্রাউন্ড মুছে PNG বানিয়ে দিন।');
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('ছবিটি পড়া যায়নি।');
  return { blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height, canvas };
}

function neckProblem(points: NeckPoints, { canvas, width, height }: Picked): string {
  const [left, bottom, right] = points;
  if (!(left[0] < bottom[0] && bottom[0] < right[0] && bottom[1] > Math.max(left[1], right[1]))) {
    return 'ক্রম ঠিক হয়নি: আগে বাঁ কলার, তারপর গলার নিচ, তারপর ডান কলার।';
  }
  const neck = Math.hypot(right[0] - left[0], right[1] - left[1]);
  if (neck < MIN_NECK_PX) return 'ছবিটি ছোট, প্রিন্টে ঝাপসা হবে। আরও বড় (হাই-রেজোলিউশন) ছবি দিন।';
  if (height - (left[1] + right[1]) / 2 < NECK_WIDTHS_BELOW * neck) {
    return 'পোশাক গলার নিচে খুব ছোট। বুক পর্যন্ত আছে এমন ছবি দিন।';
  }
  const y = Math.min(height - 1, Math.floor((left[1] + right[1]) / 2 + NECK_WIDTHS_BELOW * neck) - 1);
  const x0 = Math.max(0, Math.round((left[0] + right[0]) / 2 - (NECK_WIDTHS_ACROSS * neck) / 2));
  const across = Math.min(width - x0, Math.round(NECK_WIDTHS_ACROSS * neck));
  const row = canvas.getContext('2d')?.getImageData(x0, y, across, 1).data ?? [];
  let cloth = 0;
  for (let i = 3; i < row.length; i += 4) if (row[i] > 200) cloth += 1;
  if (cloth < (NECK_WIDTHS_ACROSS * neck) / 2) {
    return 'পোশাক বুকের কাছে খুব সরু। দুই কাঁধ ও বুক পুরো আছে এমন ছবি দিন।';
  }
  return '';
}

/** The suit on a plain figure, so a wrong click shows before customers see it. */
function FitPreview({ picked, points }: { picked: Picked; points: NeckPoints }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const [left, bottom, right] = points;
    const size = 480;
    const neck = 136;
    const scale = neck / Math.hypot(right[0] - left[0], right[1] - left[1]);
    const cut = document.createElement('canvas');
    cut.width = picked.width; cut.height = picked.height;
    const c = cut.getContext('2d');
    if (!c) return;
    c.drawImage(picked.canvas, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    const slack = (0.06 * neck) / scale;
    c.moveTo(0, 0);
    for (const [x, y] of [
      [0, left[1] - slack], [left[0] - slack, left[1] - slack], left, bottom, right,
      [right[0] + slack, right[1] - slack], [picked.width, right[1] - slack], [picked.width, 0],
    ]) c.lineTo(x, y);
    c.fill();

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#c99b7d';
    ctx.fillRect(size / 2 - neck / 2 + 2, 150, neck - 4, 170);
    ctx.fillStyle = '#d8ab8c';
    ctx.beginPath();
    ctx.ellipse(size / 2, 115, neck * 0.62, neck * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cut, size / 2 - ((left[0] + right[0]) / 2) * scale, 232 - ((left[1] + right[1]) / 2) * scale,
      picked.width * scale, picked.height * scale);
  }, [picked, points]);
  return (
    <figure className="flex flex-col items-center gap-2 rounded-xl border border-ink-100 p-3">
      <canvas ref={ref} width={480} height={480} role="img" aria-label="পোশাক পরালে যেমন দেখাবে" className="h-60 w-60 rounded-lg bg-[#78a8e0]" />
      <figcaption className="text-center text-xs text-ink-500">
        পরালে মোটামুটি এমন দেখাবে। কলার গলায় না বসলে “আগেরটা” চেপে বিন্দু আবার দিন।
      </figcaption>
    </figure>
  );
}

function UploadModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [points, setPoints] = useState<NeckPoints>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  const close = () => { setPicked(null); setPoints([]); setName(''); setError(''); onClose(); };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(''); setPoints([]);
    try {
      setPicked(await readCutout(file));
      setName((n) => n || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    } catch (e) {
      setPicked(null);
      setError(e instanceof Error ? e.message : 'ছবিটি পড়া যায়নি।');
    }
  };

  const mark = (e: MouseEvent<HTMLImageElement>) => {
    if (!picked || points.length >= 3) return;
    const box = e.currentTarget.getBoundingClientRect();
    setPoints([...points, [
      Math.round(((e.clientX - box.left) / box.width) * picked.width),
      Math.round(((e.clientY - box.top) / box.height) * picked.height),
    ]]);
  };

  const problem = picked && points.length === 3 ? neckProblem(points, picked) : '';
  const save = useMutation({
    mutationFn: async () => {
      if (!picked) return;
      await uploadSuit(picked.blob, name.trim(), points);
    },
    onSuccess: () => { toast.success('পোশাক যোগ হয়েছে', name); onSaved(); close(); },
    onError: (e: Error) => setError(e.message),
  });
  const ready = Boolean(picked && points.length === 3 && !problem && name.trim().length >= 2);

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="পোশাক আপলোড"
      description="ব্যাকগ্রাউন্ড মোছা PNG দিন, তারপর ছবির উপর গলার তিনটি জায়গায় ক্লিক করুন।"
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={close}>বাতিল</button>
          <button type="button" className={btn.primary} disabled={!ready || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'সংরক্ষণ হচ্ছে…' : 'পোশাক সংরক্ষণ'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!picked ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-ink-200 px-6 py-12 text-center hover:border-ink-300 hover:bg-ink-50/50">
            <UploadCloud className="h-6 w-6 text-primary-dark" aria-hidden />
            <span className="mt-3 text-sm font-semibold text-text-dark">পোশাকের PNG বেছে নিন</span>
            <span className="mt-1 text-xs text-ink-500">সোজা সামনে থেকে তোলা, দুই কাঁধসহ, গলার নিচে বুক পর্যন্ত</span>
            <input type="file" accept="image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-text-dark" aria-live="polite">
                {points.length < 3 ? `ক্লিক ${points.length + 1}/3: ${STEPS[points.length]}` : 'তিনটি বিন্দু দেওয়া হয়েছে।'}
              </p>
              <button type="button" className={btn.secondary} disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>
                <Undo2 className="h-4 w-4" aria-hidden /> আগেরটা
              </button>
            </div>
            <div className="flex justify-center rounded-xl bg-ink-100 p-3">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picked.url} alt="আপলোড করা পোশাক" onClick={mark} className="max-h-[50vh] w-auto max-w-full cursor-crosshair" />
                {points.map(([x, y], i) => (
                  <span
                    key={i}
                    className="pointer-events-none absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-red-600 text-[10px] font-bold text-white"
                    style={{ left: `${(x / picked.width) * 100}%`, top: `${(y / picked.height) * 100}%` }}
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            </div>
            {points.length === 3 && !problem && <FitPreview picked={picked} points={points} />}
            <label className="block">
              <span className={field.label}>নাম (গ্রাহক এটা দেখবে)</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={field.input} placeholder="যেমন: নেভি স্যুট ও টাই" />
            </label>
            <button type="button" className="text-sm font-medium text-primary-dark hover:underline" onClick={() => { setPicked(null); setPoints([]); }}>
              অন্য ছবি
            </button>
          </>
        )}
        {(error || problem) && <Alert tone="error">{error || problem}</Alert>}
      </div>
    </Modal>
  );
}

export default function AdminSuitsPage() {
  const client = useQueryClient();
  const { data: suits, error, isPending, refetch } = useQuery({ queryKey: ['suits', 'admin'], queryFn: listAllSuits });
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<Suit | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ['suits'] });

  const toggle = useMutation({
    mutationFn: (s: Suit) => setSuitActive(s.id, !s.active),
    onSuccess: refresh,
    onError: (e: Error) => toast.error('বদলানো যায়নি', e.message),
  });
  const remove = useMutation({
    mutationFn: (s: Suit) => deleteSuit(s.id),
    onSuccess: () => { setRemoving(null); refresh(); },
    onError: (e: Error) => toast.error('মোছা যায়নি', e.message),
  });

  return (
    <AdminPage
      title="পোশাক (স্যুট)"
      description="এখানে যোগ করা পোশাক গ্রাহক ছবিতে পরতে পারবে। সেটিংসে “পোশাক বদল” চালু থাকতে হবে।"
      actions={
        <button type="button" className={btn.primary} onClick={() => setUploading(true)}>
          <Plus className="h-4 w-4" aria-hidden /> পোশাক আপলোড
        </button>
      }
    >
      {error ? <QueryError error={error} onRetry={() => refetch()} />
        : isPending ? <Skeleton className="h-48 w-full" />
        : !suits?.length ? (
          <Empty icon={Shirt} title="এখনো কোনো পোশাক নেই" body="ব্যাকগ্রাউন্ড মোছা স্যুট বা ব্লেজারের PNG আপলোড করুন।" />
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {suits.map((s) => (
              <li key={s.id} className="overflow-hidden rounded-xl border border-ink-100 bg-white">
                <div className="flex aspect-square items-end justify-center bg-ink-50 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={suitImageUrl(s.id)} alt={s.name} className={`max-h-full max-w-full ${s.active ? '' : 'opacity-40'}`} />
                </div>
                <div className="space-y-2 p-3">
                  <p className="truncate text-sm font-semibold text-text-dark">{s.name}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={s.active ? 'good' : 'neutral'}>{s.active ? 'চালু' : 'লুকানো'}</Badge>
                    <div className="flex gap-1.5">
                      <button type="button" className={btn.icon} aria-label={s.active ? 'লুকান' : 'চালু করুন'} disabled={toggle.isPending} onClick={() => toggle.mutate(s)}>
                        {s.active ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                      </button>
                      <button type="button" className={btn.icon} aria-label="মুছুন" onClick={() => setRemoving(s)}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      <UploadModal open={uploading} onClose={() => setUploading(false)} onSaved={refresh} />
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
        title="পোশাকটি মুছবেন?"
        body={`“${removing?.name ?? ''}” স্থায়ীভাবে মুছে যাবে। শুধু আড়াল করতে চাইলে চোখের বোতাম ব্যবহার করুন।`}
        confirmLabel="মুছুন"
        danger
        busy={remove.isPending}
      />
    </AdminPage>
  );
}
