import React, { useEffect } from 'react'
import { AlertTriangle, ExternalLink } from 'lucide-react'
import { cn } from '../lib/utils'

/**
 * Development/Deployment helper: warns if VITE_API_URL is not configured
 * when running in production (non-localhost).
 */
export const ApiConfigCheck: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined') return

    const isLocalhost = window.location.hostname === 'localhost' ||
                        window.location.hostname === '127.0.0.1'
    const apiUrl = import.meta.env.VITE_API_URL

    if (!isLocalhost && !apiUrl) {
      console.warn(
        '[ApiConfigCheck] VITE_API_URL is not set! ' +
        'The frontend cannot reach the backend API. ' +
        'Set VITE_API_URL in your Vercel environment variables to your backend URL (e.g., https://api.yourdomain.com).'
      )
    }
  }, [])

  // This component renders nothing - it's just for console warnings
  return null
}
