const MAX = 1200

/** Zielgröße: längste Seite höchstens MAX Pixel, nie vergrößert. */
export function fitSize(width: number, height: number, max = MAX): [number, number] {
  const f = Math.min(1, max / Math.max(width, height))
  return [Math.max(1, Math.round(width * f)), Math.max(1, Math.round(height * f))]
}

/** Verkleinert ein Foto und speichert es neu als JPEG. Aufnahmeort und andere Metadaten fallen dabei weg. */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    ;[canvas.width, canvas.height] = fitSize(img.naturalWidth, img.naturalHeight)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.75)
    if (!isPhoto(data)) throw new Error('Bild konnte nicht verarbeitet werden')
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const isPhoto = (v: unknown) => typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)
