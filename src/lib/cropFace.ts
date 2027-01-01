/** A face position as fractions of the photo, as returned by the AI service. */
export interface FaceBox { x: number; y: number; w: number; h: number }

export interface Rect { left: number; top: number; width: number; height: number }

/**
 * The head-and-shoulders area of one person, in pixels, with their face in the
 * exact middle: that is how the AI service knows whom to keep when friends are
 * in it too. It may reach past the photo's sides.
 */
export function personRect(faces: FaceBox[], index: number, width: number, height: number): Rect {
  const face = faces[index];
  const reach = 2.1 * face.w * width;
  const middle = (face.x + face.w / 2) * width;
  const faceTop = face.y * height;
  const faceHeight = face.h * height;
  const top = Math.max(0, faceTop - 0.9 * faceHeight);
  const bottom = Math.min(height, faceTop + 3.4 * faceHeight);
  return { left: middle - reach, top, width: reach * 2, height: bottom - top };
}

/** Just the face with a little margin, for the picker thumbnails. */
export function thumbnailRect(face: FaceBox, width: number, height: number): Rect {
  const left = Math.max(0, (face.x - face.w * 0.25) * width);
  const top = Math.max(0, (face.y - face.h * 0.25) * height);
  return {
    left,
    top,
    width: Math.min(width - left, face.w * 1.5 * width),
    height: Math.min(height - top, face.h * 1.5 * height),
  };
}

/** Cut a region out of a photo, honouring its EXIF rotation. */
export async function cropPhoto(file: Blob, rect: (width: number, height: number) => Rect): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { left, top, width, height } = rect(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas unavailable');
    context.fillStyle = '#808080'; // shows only where the area leaves the photo
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, -left, -top);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
    if (!blob) throw new Error('crop failed');
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/** Turn a photo a quarter to the left, as the AI service does for prints. */
export async function turnPhoto(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.height;
    canvas.height = bitmap.width;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas unavailable');
    context.translate(0, bitmap.width);
    context.rotate(-Math.PI / 2);
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.97));
    if (!blob) throw new Error('turn failed');
    return blob;
  } finally {
    bitmap.close();
  }
}
