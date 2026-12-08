import axios from 'axios'

const DEFAULT_CLOUD_API_URL = 'https://animal-detection-532v.onrender.com'

const normalizeHostUrl = (raw) => {
  if (!raw || !raw.trim()) return ''
  let clean = raw.trim().replace(/\/+$/, '').replace(/\/api$/i, '')
  if (!/^https?:\/\//i.test(clean)) {
    const isLocal = /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(clean)
    clean = `${isLocal ? 'http' : 'https'}://${clean}`
  }
  return clean
}

const isVercelFrontendHost = (url) => {
  if (!url || typeof window === 'undefined') return false
  try {
    const parsed = new URL(url)
    return parsed.hostname.endsWith('.vercel.app') && parsed.hostname === window.location.hostname
  } catch {
    return false
  }
}

// Get configured backend URL from localStorage (RailVision AI), env, Vercel fallback, or relative path
export const getApiBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const rawCustom = localStorage.getItem('railvision_api_url') || localStorage.getItem('railguard_api_url')
    const normalized = normalizeHostUrl(rawCustom)
    if (normalized && !isVercelFrontendHost(normalized)) {
      return normalized
    }
    // Auto-clear mistakenly saved Vercel frontend URL so default cloud backend takes over
    if (rawCustom && isVercelFrontendHost(normalized)) {
      localStorage.removeItem('railvision_api_url')
      localStorage.removeItem('railguard_api_url')
    }
  }
  if (import.meta.env.VITE_API_URL) {
    return normalizeHostUrl(import.meta.env.VITE_API_URL)
  }
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app')) {
    return DEFAULT_CLOUD_API_URL
  }
  return ''
}

export const setApiBaseUrl = (url) => {
  if (typeof window !== 'undefined') {
    const normalized = normalizeHostUrl(url)
    if (!normalized || isVercelFrontendHost(normalized)) {
      localStorage.removeItem('railvision_api_url')
      localStorage.removeItem('railguard_api_url')
    } else {
      localStorage.setItem('railvision_api_url', normalized)
    }
  }
}

// Create Axios client with 120s timeout to handle Render free-tier CPU inference & slow mobile uploads
const api = axios.create({
  timeout: 120000,
})

// Dynamically attach baseURL for every request
api.interceptors.request.use((config) => {
  const base = getApiBaseUrl()
  config.baseURL = base ? `${base}/api` : '/api'
  return config
})

// Catch SPA HTML fallback responses (common when Vercel frontend lacks VITE_API_URL)
api.interceptors.response.use(
  (response) => {
    if (
      typeof response.data === 'string' &&
      response.data.trimStart().startsWith('<')
    ) {
      const err = new Error(
        'Backend API not connected (received HTML instead of JSON). Open Server Settings in the top bar and enter your FastAPI backend URL.'
      )
      err.isHtmlFallback = true
      return Promise.reject(err)
    }
    return response
  },
  (error) => Promise.reject(error)
)

/** Resolve relative backend URLs like /outputs/... against configured API host */
export const resolveApiAssetUrl = (path) => {
  if (!path) return ''
  if (/^https?:\/\//i.test(path)) return path
  const base = getApiBaseUrl()
  return base ? `${base}${path.startsWith('/') ? '' : '/'}${path}` : path
}

/** Format user-friendly diagnostics from Axios / FastAPI errors */
export const formatApiError = (err, fallback = 'Request failed.') => {
  if (!err) return fallback
  if (err.isHtmlFallback) return err.message
  const detail = err.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  const status = err.response?.status
  if (status === 405 || status === 404) {
    return `Backend endpoint unavailable (HTTP ${status}). Verify your FastAPI server is running and configured in Server Settings.`
  }
  if (status === 413) {
    return 'Uploaded file is too large for the server proxy (HTTP 413). Try a smaller video or higher keyframe sampling.'
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Backend server is starting up or temporarily unavailable (HTTP ${status}). Wait ~30s and retry.`
  }
  if (err.code === 'ECONNABORTED') {
    return 'Request timed out while uploading or running inference. If using Render free tier, wait 30s for cold-start and retry.'
  }
  if (err.message === 'Network Error') {
    return 'Cannot reach AI backend server. Start the local backend or set your Render server URL in Header -> Server Settings.'
  }
  return err.message || fallback
}

/** GET /api/health (with configurable timeout) */
export const getHealth = (timeout = 25000) => api.get('/health', { timeout })

/**
 * POST /api/detect/image
 * @param {File} file
 * @param {object} settings  { confidence, showLabels, showConf, dangerZone }
 * @param {object} options   { returnImage, fastMode }
 */
export const detectImage = (file, settings = {}, options = {}) => {
  const fd = new FormData()
  fd.append('file',         file)
  fd.append('confidence',   settings.confidence   ?? 0.40)
  fd.append('show_labels',  settings.showLabels   ?? true)
  fd.append('show_conf',    settings.showConf     ?? true)
  fd.append('danger_zone',  JSON.stringify(settings.dangerZone ?? []))
  fd.append('return_image', options.returnImage  ?? true)
  fd.append('fast_mode',    options.fastMode     ?? false)
  return api.post('/detect/image', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
}

/**
 * POST /api/detect/video
 * @param {File} file
 * @param {object} settings
 * @param {function} onProgress  (pct: number) => void
 */
export const detectVideo = (file, settings = {}, onProgress) => {
  const fd = new FormData()
  fd.append('file',        file)
  fd.append('confidence',  settings.confidence  ?? 0.40)
  fd.append('show_labels', settings.showLabels  ?? true)
  fd.append('show_conf',   settings.showConf    ?? true)
  fd.append('sample_rate', settings.sampleRate  ?? 1)
  fd.append('danger_zone', JSON.stringify(settings.dangerZone ?? []))
  return api.post('/detect/video', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 300000, // 5 min allowance for large video uploads
    onUploadProgress: onProgress
      ? (e) => { if (e.total) onProgress(Math.round((e.loaded / e.total) * 100)) }
      : undefined,
  })
}

/** GET /api/jobs/:jobId */
export const pollJob = (jobId) => api.get(`/jobs/${jobId}`)

/** GET /api/results/:jobId */
export const getResults = (jobId) => api.get(`/results/${jobId}`)

/** GET /api/download/:jobId — returns full download URL */
export const downloadUrl = (jobId) => {
  const base = getApiBaseUrl()
  return `${base}/api/download/${jobId}`
}

// ── Independent Module 1: Traffic Sign AI ───────────────────────────────────
export const getTrafficSignHealth = (timeout = 25000) =>
  api.get('/traffic-sign/health', { timeout })

export const detectTrafficSignImage = (file, settings = {}, options = {}) => {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('confidence', settings.confidence ?? 0.35)
  fd.append('show_labels', settings.showLabels ?? true)
  fd.append('show_conf', settings.showConf ?? true)
  fd.append('return_image', options.returnImage ?? true)
  fd.append('fast_mode', options.fastMode ?? false)
  return api.post('/traffic-sign/detect/image', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

// ── Independent Module 2: Traffic Signal AI ─────────────────────────────────
export const getTrafficSignalHealth = (timeout = 25000) =>
  api.get('/traffic-signal/health', { timeout })

export const detectTrafficSignalImage = (file, settings = {}, options = {}) => {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('confidence', settings.confidence ?? 0.35)
  fd.append('show_labels', settings.showLabels ?? true)
  fd.append('show_conf', settings.showConf ?? true)
  fd.append('return_image', options.returnImage ?? true)
  fd.append('fast_mode', options.fastMode ?? false)
  return api.post('/traffic-signal/detect/image', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
