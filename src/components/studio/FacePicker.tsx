'use client';

import { useEffect, useState } from 'react';
import { cropPhoto, thumbnailRect, type FaceBox } from '@/lib/cropFace';

/** "Whose photo is this?" — one button per person found in the picture. */
export default function FacePicker({ file, faces, onPick }: {
  file: Blob;
  faces: FaceBox[];
  onPick: (index: number) => void;
}) {
  const [thumbs, setThumbs] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    (async () => {
      for (const face of faces) {
        const crop = await cropPhoto(file, (w, h) => thumbnailRect(face, w, h));
        if (cancelled) return;
        urls.push(URL.createObjectURL(crop));
      }
      setThumbs([...urls]);
    })().catch(() => setThumbs([]));
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [file, faces]);

  return (
    <div className="mt-3 rounded-2xl bg-amber-100 p-3 text-amber-900" role="group" aria-label="কার ছবি বানাবেন">
      <p className="font-bold">ছবিতে {faces.length} জন আছেন। কার ছবি বানাবেন?</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {faces.map((_, i) => (
          <button key={i} type="button" onClick={() => onPick(i)} aria-label={`বাম থেকে ${i + 1} নম্বর জন`}
            className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl bg-white font-semibold">
            {thumbs[i]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={thumbs[i]} alt="" className="h-full w-full object-cover" />
              : i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
