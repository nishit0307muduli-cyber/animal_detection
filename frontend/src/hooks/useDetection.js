import { useState, useCallback, useRef } from 'react'
import { detectImage, detectVideo, pollJob, getResults, formatApiError } from '../services/api'

const POLL_INTERVAL = 1500   // ms

export function useDetection() {
  const [status,        setStatus]      = useState('idle')  // idle|uploading|processing|completed|error
  const [imageResult,   setImageResult] = useState(null)
  const [videoJob,      setVideoJob]    = useState(null)    // { jobId, progress, status, message }
  const [videoResult,   setVideoResult] = useState(null)
  const [error,         setError]       = useState(null)
  const [uploadPct,     setUploadPct]   = useState(0)
  const pollRef = useRef(null)

  const _stopPoll = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  const _startPoll = useCallback((jobId) => {
    _stopPoll()
    let consecutiveErrors = 0
    pollRef.current = setInterval(async () => {
      try {
        const { data: jobStatus } = await pollJob(jobId)
        consecutiveErrors = 0
        setVideoJob((prev) => ({ ...prev, ...jobStatus }))

        if (jobStatus.status === 'completed') {
          _stopPoll()
          const { data: result } = await getResults(jobId)
          setVideoResult(result)
          setStatus('completed')
        } else if (jobStatus.status === 'error') {
          _stopPoll()
          setError(jobStatus.error || 'Video processing failed.')
          setStatus('error')
        }
      } catch (e) {
        consecutiveErrors += 1
        console.warn('Poll error:', e.message)
        if (e.response?.status === 404 || consecutiveErrors >= 5) {
          _stopPoll()
          setError(formatApiError(e, 'Lost connection while polling video processing job.'))
          setStatus('error')
        }
      }
    }, POLL_INTERVAL)
  }, [])

  const runImageDetection = useCallback(async (file, settings) => {
    _stopPoll()
    setStatus('uploading')
    setError(null)
    setImageResult(null)
    setVideoResult(null)
    setVideoJob(null)
    try {
      const { data } = await detectImage(file, settings)
      setImageResult(data)
      setStatus('completed')
    } catch (e) {
      setError(formatApiError(e, 'Detection failed.'))
      setStatus('error')
    }
  }, [])

  const runVideoDetection = useCallback(async (file, settings) => {
    _stopPoll()
    setStatus('uploading')
    setError(null)
    setImageResult(null)
    setVideoResult(null)
    setUploadPct(0)
    try {
      const { data } = await detectVideo(file, settings, setUploadPct)
      const jobId = data.job_id
      setVideoJob({ jobId, status: 'queued', progress: 0, message: 'Queued…' })
      setStatus('processing')
      _startPoll(jobId)
    } catch (e) {
      setError(formatApiError(e, 'Video upload failed.'))
      setStatus('error')
    }
  }, [_startPoll])

  const reset = useCallback(() => {
    _stopPoll()
    setStatus('idle')
    setError(null)
    setImageResult(null)
    setVideoResult(null)
    setVideoJob(null)
    setUploadPct(0)
  }, [])

  return {
    status, error, uploadPct,
    imageResult, videoJob, videoResult,
    runImageDetection, runVideoDetection, reset,
  }
}
