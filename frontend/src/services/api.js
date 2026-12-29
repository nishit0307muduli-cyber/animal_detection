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

const isSameFrontendHost = (url) => {
  if (!url || typeof window === 'undefined') return false
  try {
    const parsed = new URL(url)
    return parsed.hostname === window.location.hostname && !parsed.hostname.endsWith('.onrender.com')
  } catch {
    return false
  }
}

const isLocalOrBackendOrigin = (hostname) => {
  if (!hostname) return true
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.onrender.com')) {
    return true
  }
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
}

// Get configured backend URL from localStorage (RailVision AI), env, cloud fallback, or relative path
export const getApiBaseUrl = () => {
  if (typeof window !== 'undefined' && !isLocalOrBackendOrigin(window.location.hostname)) {
    // Hosted web deployments always auto-connect seamlessly without manual API setup
    localStorage.removeItem('railvision_api_url')
    localStorage.removeItem('railguard_api_url')
    if (import.meta.env.VITE_API_URL) {
      return normalizeHostUrl(import.meta.env.VITE_API_URL)
    }
    return DEFAULT_CLOUD_API_URL
  }
  if (typeof window !== 'undefined') {
    const rawCustom = localStorage.getItem('railvision_api_url') || localStorage.getItem('railguard_api_url')
    const normalized = normalizeHostUrl(rawCustom)
    if (normalized && !isSameFrontendHost(normalized)) {
      return normalized
    }
    if (rawCustom && isSameFrontendHost(normalized)) {
      localStorage.removeItem('railvision_api_url')
      localStorage.removeItem('railguard_api_url')
    }
  }
  if (import.meta.env.VITE_API_URL) {
    return normalizeHostUrl(import.meta.env.VITE_API_URL)
  }
  return ''
}

export const setApiBaseUrl = (url) => {
  if (typeof window !== 'undefined') {
    const normalized = normalizeHostUrl(url)
    if (!normalized || isSameFrontendHost(normalized)) {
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
        'Detection service is temporarily unavailable. Please try again in a moment.'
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
    return `Service endpoint unavailable (HTTP ${status}). Please try again shortly.`
  }
  if (status === 413) {
    return 'Uploaded file is too large. Try a smaller video or higher keyframe sampling.'
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Detection service is starting up (HTTP ${status}). Please wait ~30s and retry.`
  }
  if (err.code === 'ECONNABORTED') {
    return 'Request timed out while uploading or processing. If the service just woke up, wait ~30s and retry.'
  }
  if (err.message === 'Network Error') {
    return 'Unable to reach the detection service right now. Please wait a moment and retry.'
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
