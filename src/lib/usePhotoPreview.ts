'use client';

import { useEffect, useState } from 'react';
import { apiClient } from './apiClient';
import { aiErrorMessage } from './aiError';
import type { FaceBox } from './cropFace';

/** What the finished picture has to match. */
export interface PhotoOptions {
  preset: string;
  photoType: string;
  theme: string;
  bgColor: string;
  suit: string;
  width: number;
  height: number;
  /** Printed as it is, with no cut-out: the preview is the final file. */
  final: boolean;
}

export interface AiResult {
  image_base64: string;
  /** The group fits the paper better sideways, so the preview is turned. */
  turned?: boolean;
  foreground_rgba_base64?: string;
  backdrop_base64?: string;
  original_crop_base64?: string | null;
  needs_review?: boolean;
  review_reasons?: string[];
  warnings?: string[];
  faces?: FaceBox[];
  removed_area_pct?: number;
  removed_max_component_px?: number;
  width?: number;
  height?: number;
}

interface Made { file: File; key: string; ai: AiResult; finished: Blob | null }
interface Failed { file: File; key: string; message: string }

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const SMALL_PRINT_PX = 700; // every ID size; bigger prints need the full photo
const ENOUGH_PX = 3000;
const lighterCopies = new WeakMap<File, Promise<File>>();

/** A phone photo is 3-8 MB, far more than an ID print can show. Sending a
 *  lighter copy saves the customer's data on every try. */
function lighter(file: File): Promise<File> {
  let copy = lighterCopies.get(file);
  if (!copy) {
    copy = shrink(file).catch(() => file);
    lighterCopies.set(file, copy);
  }
  return copy;
}

async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = ENOUGH_PX / Math.max(bitmap.width, bitmap.height);
    if (scale >= 1) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    return blob && blob.size < file.size ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } finally {
    bitmap.close();
  }
}

async function makePhoto(file: File, o: PhotoOptions): Promise<AiResult> {
  const form = new FormData();
  form.append('file', Math.max(o.width, o.height) <= SMALL_PRINT_PX ? await lighter(file) : file);
  form.append('preset', o.preset);
  form.append('photo_type', o.photoType);
  form.append('backdrop_style', o.theme);
  form.append('bg_color_hex', o.bgColor);
  form.append('suit_type', o.suit);
  form.append('paper', 'auto');
  form.append('target_width_px', String(o.width));
  form.append('target_height_px', String(o.height));
  form.append('auto_retouch', 'true');
  form.append('response_format', 'json');
  for (let tries = 1; ; tries += 1) {
    try {
      const res = await apiClient.post<AiResult>('/v1/photo-studio/ai-process', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 240000,
      });
      if (!res.data?.image_base64) throw Object.assign(new Error('no image'), { status: res.status });
      return res.data;
    } catch (err) {
      // Other customers' photos are being made: wait for a place.
      const status = (err as { status?: number }).status;
      if ((status !== 429 && status !== 503) || tries >= 6) throw err;
      await pause(5000 * tries);
    }
  }
}

/**
 * Starts as soon as a photo is chosen, and again whenever the options no
 * longer match, so nobody has to press a button and then wait. One at a
 * time: changing five options during the first wait costs one more try, not
 * five. The server keeps the cut-out, so later tries are quick.
 */
export function usePhotoPreview(file: File | null, options: PhotoOptions) {
  const key = JSON.stringify(options);
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const current = made && made.file === file && made.key === key ? made : null;
  const error = failed && failed.file === file && failed.key === key ? failed.message : '';
  const due = !!file && !current && !error;

  useEffect(() => {
    if (!file || !due || running) return;
    const timer = setTimeout(async () => {
      setRunning(true);
      try {
        const o = JSON.parse(key) as PhotoOptions;
        const ai = await makePhoto(file, o);
        const finished = o.final ? await (await fetch(ai.image_base64)).blob() : null;
        setMade({ file, key, ai, finished });
      } catch (err) {
        setFailed({ file, key, message: aiErrorMessage((err as { status?: number }).status) });
      } finally {
        setRunning(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [file, key, due, running]);

  useEffect(() => {
    if (!due) return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - from) / 1000), 500);
    return () => { clearInterval(timer); setSeconds(0); };
  }, [due, file]);

  return {
    /** The latest picture of this photo. Only orderable when `ready`: until
     *  then it still shows the options chosen before. */
    ai: made && made.file === file ? made.ai : null,
    ready: !!current,
    /** The exact picture to print, when it is not simply the preview. */
    finished: current?.finished ?? null,
    making: due,
    seconds,
    error,
    retry: () => setFailed(null),
    applyEdit: (blob: Blob, url: string) =>
      setMade((m) => (m ? { ...m, finished: blob, ai: { ...m.ai, image_base64: url } } : m)),
  };
}
