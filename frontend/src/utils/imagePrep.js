/**
 * Normalize & optimize recent camera photos (e.g., high-MP mobile JPEGs, HEIC/AVIF/JFIF)
 * cleanly in the browser before upload so large camera captures never fail or time out.
 */
export async function prepareCameraImageForUpload(file) {
  if (!file) return file

  const name = (file.name || '').toLowerCase()
  const type = (file.type || '').toLowerCase()
  const needsConvert =
    file.size > 3.5 * 1024 * 1024 ||
    /\.(heic|heif|avif|tiff?|jfif|bmp)$/i.test(name) ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(type)

  if (!needsConvert) return file

  try {
    let source = null
    let width = 0
    let height = 0

    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file)
      width = source.width
      height = source.height
    } else {
      const url = URL.createObjectURL(file)
      try {
        source = await new Promise((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.onerror = reject
          img.src = url
        })
        width = source.naturalWidth
        height = source.naturalHeight
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    if (!width || !height) return file

    const maxDim = 1600
    const scale = Math.min(1, maxDim / Math.max(width, height))
    const targetW = Math.max(1, Math.round(width * scale))
    const targetH = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    ctx.drawImage(source, 0, 0, targetW, targetH)
    if (typeof source.close === 'function') source.close()

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) return file

    const baseName = (file.name || 'camera_photo').replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() })
  } catch {
    // Fallback to original file if browser cannot decode exotic image formats natively
    return file
  }
}
