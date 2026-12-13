import React, { useState, useRef, useCallback, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mic, MicOff, Play, Pause, Square, Upload, X, CheckCircle, Loader2, Trash2, Edit, FileText, ArrowRight, AlertTriangle } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { cn } from '../lib/utils'
import type { Project, VoiceTranscript } from '../types'

interface VoiceBriefProps {
  projectId?: string
}

const VoiceBriefContent: React.FC<VoiceBriefProps> = ({ projectId: initialProjectId }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { projectId } = useParams<{ projectId: string }>()
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const currentProjectId = initialProjectId || projectId || selectedProjectId

  const [isRecording, setIsRecording] = useState(false)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null)
  const [audioChunks, setAudioChunks] = useState<Blob[]>([])
  const [transcript, setTranscript] = useState('')
  const [correctedTranscript, setCorrectedTranscript] = useState('')
  const [transcriptId, setTranscriptId] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing' | 'ready' | 'extracting'>('idle')
  const [duration, setDuration] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [inputMode, setInputMode] = useState<'audio' | 'manual'>('audio')
  const [manualError, setManualError] = useState('')
  const [analyzingText, setAnalyzingText] = useState<string | null>(null)
  const durationIntervalRef = useRef<ReturnType<typeof setTimeout>>()
  const audioRef = useRef<HTMLAudioElement>(new Audio())
  const transcriptIdRef = useRef<string | null>(null)
  const uploadUrlRef = useRef<string | null>(null)
  const speechTranscriptRef = useRef('')
  const recognitionRef = useRef<any>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const manualTranscriptRef = useRef(false)

  const persistTranscript = async (text: string, id: string) => {
    const form = new FormData()
    form.append('corrected_text', text)
    await api.patch(`/voice/${id}/correct`, form)
  }

  const { data: project } = useQuery({
    queryKey: ['projects', currentProjectId],
    queryFn: async () => {
      const response = await api.get(`/projects/${currentProjectId}`)
      return response.data
    },
    enabled: !!currentProjectId,
  })

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: async () => {
      const response = await api.get<Project[]>('/projects')
      return response.data
    },
    enabled: !currentProjectId,
  })

  // When the user opens Voice Brief from the nav and has one project, select
  // it automatically so the recorder is ready to use.
  useEffect(() => {
    if (!currentProjectId && !selectedProjectId && projects.length === 1) {
      setSelectedProjectId(projects[0].id)
    }
  }, [currentProjectId, selectedProjectId, projects])

  const { data: transcripts = [] } = useQuery({
    queryKey: ['voice-transcripts', currentProjectId],
    queryFn: async () => {
      const response = await api.get(`/voice/${currentProjectId}`)
      return response.data
    },
    enabled: !!currentProjectId,
  })

  const getUploadUrlMutation = useMutation({
    mutationFn: async ({ filename }: { filename: string }) => {
      const response = await api.post('/voice/upload-url', { project_id: currentProjectId, filename })
      return response.data
    },
  })

  const transcribeMutation = useMutation({
    mutationFn: async (transcriptId: string) => {
      const response = await api.post('/voice/transcribe', { transcript_id: transcriptId })
      return response.data
    },
    onSuccess: (data) => {
      // The user may have typed a transcript while automatic transcription was
      // running; keep their version instead of overwriting it.
      if (manualTranscriptRef.current) {
        setStatus('ready')
        return
      }
      setTranscript(data.transcript)
      setCorrectedTranscript(data.transcript)
      setStatus('ready')
      toast.success('Transcription complete')
    },
    onError: async (_error, id) => {
      if (manualTranscriptRef.current) {
        setStatus('ready')
        return
      }
      const fallback = speechTranscriptRef.current.trim()
      if (fallback) {
        try {
          await persistTranscript(fallback, id)
        } catch {
          // The transcript still works locally even if persisting fails.
        }
        setTranscript(fallback)
        setCorrectedTranscript(fallback)
        setStatus('ready')
        toast.success('Transcribed with the browser speech engine')
      } else {
        setStatus('ready')
        toast.error('Automatic transcription is unavailable. Add a Groq or OpenAI key, or type the transcript below.')
      }
    },
  })

  const extractMutation = useMutation({
    mutationFn: async (transcriptId: string) => {
      const response = await api.post('/voice/extract', { transcript_id: transcriptId })
      return response.data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projects', currentProjectId] })
      setStatus('ready')
      setAnalyzingText(null)
      toast.success('Requirements extracted!')
      if (currentProjectId) {
        navigate(`/brief-review/${currentProjectId}`)
      }
    },
    onError: () => {
      setStatus('ready')
      setAnalyzingText(null)
      toast.error('Extraction failed')
    },
  })

  const startRecording = useCallback(async () => {
    if (!currentProjectId) {
      toast.error('Select a project first')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error('Microphone recording needs localhost or HTTPS. Use "Upload Audio File" instead.')
      return
    }

    let stream: MediaStream | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error: any) {
      if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
        toast.error('Microphone access denied. Click the lock icon 🔒 in the address bar → Allow microphone → Refresh page.', { duration: 8000 })
      } else if (error?.name === 'NotFoundError') {
        toast.error('No microphone found. Connect one, or use "Upload Audio File" instead.')
      } else {
        toast.error('Could not start microphone. Use "Upload Audio File" instead.')
      }
      return
    }

    try {
      // Allocate the signed upload slot before recording starts so a storage
      // error cannot leave the microphone running with nowhere to send audio.
      const uploadResponse = await getUploadUrlMutation.mutateAsync({
        filename: `recording_${Date.now()}.webm`,
      })
      transcriptIdRef.current = uploadResponse.transcript_id
      uploadUrlRef.current = uploadResponse.upload_url
      setTranscriptId(uploadResponse.transcript_id)

      const activeStream = stream
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
      const mimeType = preferredTypes.find((type) => {
        try {
          return MediaRecorder.isTypeSupported(type)
        } catch {
          return false
        }
      })
      const recorder = mimeType
        ? new MediaRecorder(activeStream, { mimeType })
        : new MediaRecorder(activeStream)
      const chunks: Blob[] = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }

      recorder.onstop = async () => {
        const blobType = recorder.mimeType || mimeType || 'audio/webm'
        const blob = new Blob(chunks, { type: blobType })
        setAudioBlob(blob)
        const url = URL.createObjectURL(blob)
        setAudioUrl(url)
        audioRef.current.src = url
        activeStream.getTracks().forEach(track => track.stop())

        if (!uploadUrlRef.current) {
          setStatus('idle')
          return
        }

        try {
          setStatus('transcribing')
          const response = await fetch(uploadUrlRef.current, {
            method: 'PUT',
            body: blob,
            headers: { 'Content-Type': blobType },
          })
          if (!response.ok) {
            throw new Error(`Upload failed with ${response.status}`)
          }
          if (transcriptIdRef.current) {
            transcribeMutation.mutate(transcriptIdRef.current)
          }
        } catch {
          setStatus('idle')
          toast.error('Audio upload failed. Please try again.')
        }
      }

      setMediaRecorder(recorder)
      setAudioChunks([])
      recorder.start(100) // Collect data every 100ms
      setIsRecording(true)
      setStatus('recording')
      setDuration(0)
      setTranscript('')
      setCorrectedTranscript('')
      speechTranscriptRef.current = ''

      // Use the browser speech engine for real-time voice-to-text (like GPT/Claude/Gemini)
      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognitionCtor) {
        try {
          const recognition = new SpeechRecognitionCtor()
          recognition.continuous = true
          recognition.interimResults = true
          recognition.lang = 'en-US'
          
          let interimTranscript = ''
          
          recognition.onresult = (event: any) => {
            let finalText = ''
            interimTranscript = ''
            
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const transcript = event.results[i][0].transcript
              if (event.results[i].isFinal) {
                finalText += transcript + ' '
              } else {
                interimTranscript += transcript
              }
            }
            
            if (finalText) {
              speechTranscriptRef.current += finalText
              // Update the corrected transcript in real-time with final results
              setCorrectedTranscript(prev => prev + finalText)
            }
            
            // Show interim results in real-time (like GPT/Claude)
            if (interimTranscript) {
              // Combine final transcript with interim for live preview
              const liveTranscript = speechTranscriptRef.current + interimTranscript
              setCorrectedTranscript(liveTranscript)
            }
          }
          
          recognition.onerror = (event: any) => {
            console.warn('Speech recognition error:', event.error)
            // Don't stop on no-speech or audio-capture errors, just log
            if (event.error !== 'no-speech' && event.error !== 'audio-capture') {
              recognition.stop()
            }
          }
          
          recognition.onend = () => {
            // Auto-restart if still recording
            if (isRecording && recognitionRef.current) {
              try {
                recognition.start()
              } catch {
                // Ignore restart errors
              }
            }
          }
          
          recognition.start()
          recognitionRef.current = recognition
        } catch {
          recognitionRef.current = null
        }
      }

      // Start duration timer
      durationIntervalRef.current = setInterval(() => {
        setDuration(d => d + 1)
      }, 1000)

      toast.success('Recording started')
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop())
      setIsRecording(false)
      setStatus('idle')
      toast.error('Could not prepare the recording upload. Please try again.')
    }
  }, [currentProjectId, getUploadUrlMutation])

  const stopRecording = useCallback(() => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop()
      setIsRecording(false)
      recognitionRef.current?.stop?.()
      recognitionRef.current = null
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current)
      }
    }
  }, [mediaRecorder, isRecording])

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !currentProjectId) return
    if (file.type && !file.type.startsWith('audio/')) {
      toast.error('Please choose an audio file')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Audio files must be 25MB or smaller')
      return
    }

    setAudioBlob(file)
    const url = URL.createObjectURL(file)
    setAudioUrl(url)
    audioRef.current.src = url
    toast.success('Audio file selected')

    // Get upload URL and upload
    getUploadUrlMutation.mutateAsync({ filename: file.name }).then(async (response) => {
      setTranscriptId(response.transcript_id)
      transcriptIdRef.current = response.transcript_id
      // Upload file
      const uploadResponse = await fetch(response.upload_url, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'audio/webm' },
      })
      if (!uploadResponse.ok) {
        throw new Error(`Upload failed with ${uploadResponse.status}`)
      }
      // Start transcription
      transcribeMutation.mutate(response.transcript_id)
      setStatus('transcribing')
    }).catch(() => {
      setStatus('idle')
      toast.error('Audio upload failed. Please try again.')
    })
  }

  const playAudio = () => {
    if (audioUrl) {
      audioRef.current.play()
    }
  }

  const pauseAudio = () => {
    audioRef.current.pause()
  }

  const handleTranscribe = () => {
    if (transcriptId) {
      setStatus('transcribing')
      transcribeMutation.mutate(transcriptId)
    }
  }

  // Single entry point for requirement analysis. The visible label and the
  // console log always reflect the exact text being sent, so it is easy to
  // verify that the typed script (not a default/stale prompt) is analyzed.
  const startExtraction = (id: string, text: string) => {
    const trimmed = text.trim()
    const preview = trimmed.slice(0, 50)
    console.log('[VoiceBrief] Analyzing transcript text:', text)
    setAnalyzingText(`Analyzing: ${preview}${trimmed.length > 50 ? '…' : ''}`)
    setStatus('extracting')
    extractMutation.mutate(id)
  }

  const handleExtract = async () => {
    if (!transcriptId) return
    if (!correctedTranscript.trim()) {
      setManualError('The transcript is empty. Type or paste your text first — nothing was sent for analysis.')
      toast.error('Transcript is empty. Type your text before extracting.')
      return
    }
    setManualError('')
    try {
      // Persist exactly what is in the box right now BEFORE extracting.
      // Without this the backend analyzed the previously saved (stale)
      // transcript and silently ignored the user's latest edits.
      await persistTranscript(correctedTranscript, transcriptId)
      setTranscript(correctedTranscript)
    } catch {
      toast.error('Could not save your latest edits. Nothing was analyzed.')
      return
    }
    startExtraction(transcriptId, correctedTranscript)
  }

  const handleManualAnalyze = async () => {
    if (!currentProjectId) {
      toast.error('Select a project first')
      return
    }
    if (!correctedTranscript.trim()) {
      setManualError('Manual Script is empty. Type or paste your requirements — the text you write is exactly what gets analyzed.')
      return
    }
    setManualError('')
    try {
      // Manual Script needs no audio: a transcript slot is created on demand,
      // then the typed text is saved verbatim and sent for extraction.
      let id: string = transcriptId ?? ''
      if (!id) {
        const slot = await getUploadUrlMutation.mutateAsync({ filename: 'manual-script.txt' })
        id = slot.transcript_id as string
        setTranscriptId(id)
        transcriptIdRef.current = id
      }
      await persistTranscript(correctedTranscript, id)
      setTranscript(correctedTranscript)
      setStatus('ready')
      startExtraction(id, correctedTranscript)
    } catch {
      toast.error('Could not save the manual script. Please try again.')
    }
  }

  const handleManualTranscript = async () => {
    if (!transcriptId || !correctedTranscript.trim()) return
    manualTranscriptRef.current = true
    try {
      await persistTranscript(correctedTranscript, transcriptId)
      setTranscript(correctedTranscript)
      setStatus('ready')
      toast.success('Transcript saved')
    } catch {
      manualTranscriptRef.current = false
      toast.error('Could not save the transcript')
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <nav className="flex items-center gap-2 text-body-sm text-text-muted mb-4" aria-label="Breadcrumb">
              {currentProjectId && (
                <>
                  <Link to="/dashboard" className="hover:text-accent-gold">Dashboard</Link>
                  <span>/</span>
                  <Link to={`/brief-review/${currentProjectId}`} className="hover:text-accent-gold">Review</Link>
                  <span>/</span>
                </>
              )}
              <Link to="/voice-brief" className="hover:text-accent-gold">Voice Brief</Link>
            </nav>
            <h1 className="text-display-sm font-bold text-text-primary">Voice to Project Brief</h1>
            <p className="text-body text-text-muted mt-1">
              Record or upload audio. We'll transcribe, let you correct it, then extract requirements with quote verification.
            </p>
          </div>

          {/* Recording Panel */}
          <Card className="mb-8">
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <h2 className="text-heading-md font-semibold text-text-primary">Step 1: Provide Your Brief</h2>
                <div className="tabs" role="tablist" aria-label="Input method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'audio'}
                    className={cn('tab', inputMode === 'audio' && 'tab-active')}
                    onClick={() => setInputMode('audio')}
                  >
                    Record / Upload
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'manual'}
                    className={cn('tab', inputMode === 'manual' && 'tab-active')}
                    onClick={() => setInputMode('manual')}
                  >
                    Manual Script
                  </button>
                </div>
              </div>

              {analyzingText && (
                <div className="mb-6 p-3 rounded-lg bg-accent-gold/10 border border-accent-gold/20 text-body-sm text-accent-gold-dark flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                  <span className="truncate">{analyzingText}</span>
                </div>
              )}

              {!currentProjectId && (
                <div className="mb-6 p-4 rounded-lg bg-accent-gold/5 border border-accent-gold/20">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-accent-gold flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium text-text-primary">Choose a project first</p>
                      <p className="text-body-sm text-text-muted mt-1">
                        Voice recordings and extracted requirements are attached to a project.
                      </p>
                      {projects.length > 0 ? (
                        <div className="mt-3 max-w-sm">
                          <Select
                            label="Project"
                            value={selectedProjectId}
                            onChange={setSelectedProjectId}
                            options={projects.map((p) => ({ value: p.id, label: p.title }))}
                            placeholder="Select a project"
                          />
                        </div>
                      ) : (
                        <Link to="/new-brief" className="inline-block mt-3 text-body-sm text-accent-gold hover:underline">
                          Create a project first
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {inputMode === 'manual' ? (
                <div className="space-y-4">
                  <p className="text-body-sm text-text-muted">
                    Type or paste the client's requirements in your own words. Exactly this text is
                    saved to the project and sent for requirement analysis — no default or
                    hard-coded prompt is ever substituted.
                  </p>
                  <Textarea
                    value={correctedTranscript}
                    onChange={(e) => {
                      setCorrectedTranscript(e.target.value)
                      if (manualError) setManualError('')
                    }}
                    rows={10}
                    placeholder="Example: We need an e-commerce website with a product catalog, shopping cart and secure checkout. Budget $8000, launch before December 20..."
                  />
                  {manualError && (
                    <p className="text-body-sm text-error" role="alert">{manualError}</p>
                  )}
                  <div className="flex items-center gap-4">
                    <Button
                      variant="primary"
                      onClick={handleManualAnalyze}
                      disabled={extractMutation.isPending || getUploadUrlMutation.isPending || !currentProjectId}
                    >
                      {extractMutation.isPending || getUploadUrlMutation.isPending ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin mr-2" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <ArrowRight className="w-5 h-5 mr-2" />
                          Analyze Manual Script
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ) : isRecording ? (
                <div className="space-y-6">
                  <div className="text-center">
                    <div className="relative inline-flex items-center justify-center">
                      <div className="w-32 h-32 rounded-full border-4 border-accent-gold/20" />
                      <div className="absolute inset-0 w-32 h-32 rounded-full border-4 border-accent-gold border-t-transparent animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-display-lg font-bold text-text-primary font-mono">
                          {formatTime(duration)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-4 text-body text-text-secondary">Recording in progress...</p>
                  </div>
                  <div className="flex justify-center gap-4">
                    <Button variant="danger" size="lg" onClick={stopRecording} leftIcon={<MicOff className="w-5 h-5" />}>
                      Stop Recording
                    </Button>
                  </div>
                </div>
              ) : audioBlob ? (
                <div className="space-y-6">
                  <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-lg">
                    <div className="w-16 h-16 rounded-xl bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                      <FileText className="w-8 h-8" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-text-primary">Audio ready</p>
                      <p className="text-body-sm text-text-muted">
                        Duration: {formatTime(duration)} • Size: {(audioBlob.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="secondary" onClick={playAudio} leftIcon={<Play className="w-4 h-4" />}>
                        Play
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => { setAudioBlob(null); setAudioUrl(null); setDuration(0); }}>
                        <X className="w-4 h-4" />
                        Remove
                      </Button>
                    </div>
                  </div>

                  {status === 'transcribing' && (
                    <div className="flex items-center gap-4 p-4 bg-warning/10 border border-warning/20 rounded-lg">
                      <Loader2 className="w-6 h-6 animate-spin text-warning" />
                      <span className="text-warning font-medium">Transcribing audio...</span>
                    </div>
                  )}

                  {transcript && status !== 'transcribing' && (
                    <div className="space-y-4">
                      <div className="p-4 bg-success/10 border border-success/20 rounded-lg">
                        <div className="flex items-center gap-2 text-success mb-2">
                          <CheckCircle className="w-5 h-5" />
                          <span className="font-medium">Transcription complete</span>
                        </div>
                        <p className="text-body-sm text-text-muted">Review and correct the transcript below, then extract requirements.</p>
                      </div>

                      <div className="space-y-4">
                        <h3 className="text-heading-sm font-semibold text-text-primary">Step 2: Review Transcript</h3>
                        <Textarea
                          value={correctedTranscript}
                          onChange={(e) => setCorrectedTranscript(e.target.value)}
                          rows={8}
                          placeholder="Transcript will appear here..."
                        />
                        {manualError && (
                          <p className="text-body-sm text-error" role="alert">{manualError}</p>
                        )}
                        <div className="flex gap-4">
                          <Button
                            variant="secondary"
                            onClick={() => setTranscript(correctedTranscript)}
                            disabled={correctedTranscript === transcript}
                          >
                            Use Original
                          </Button>
                          <Button
                            variant="primary"
                            onClick={handleExtract}
                            disabled={extractMutation.isPending}
                          >
                            {extractMutation.isPending ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                                Extracting...
                              </>
                            ) : (
                              <>
                                <ArrowRight className="w-5 h-5 mr-2" />
                                Extract Requirements
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {!transcript && (
                    <div className="space-y-4">
                      {status !== 'transcribing' && (
                        <div className="flex gap-4">
                          <Button
                            leftIcon={<Loader2 className="w-4 h-4" />}
                            onClick={handleTranscribe}
                            disabled={!transcriptId}
                          >
                            Transcribe Audio
                          </Button>
                          <Button variant="ghost" onClick={() => { setAudioBlob(null); setAudioUrl(null); setDuration(0); }}>
                            <X className="w-4 h-4" />
                            Re-record
                          </Button>
                        </div>
                      )}
                      <div className="pt-4 border-t border-border-light space-y-3">
                        <p className="text-body-sm text-text-muted">
                          {status === 'transcribing'
                            ? 'Automatic transcription is running. You can type or paste the transcript manually instead and continue the workflow.'
                            : 'No transcription key configured? Type or paste the transcript manually and continue the workflow.'}
                        </p>
                        <Textarea
                          value={correctedTranscript}
                          onChange={(e) => setCorrectedTranscript(e.target.value)}
                          rows={5}
                          placeholder="Type the client's spoken requirements here..."
                        />
                        <Button
                          variant="primary"
                          onClick={handleManualTranscript}
                          disabled={!correctedTranscript.trim() || !transcriptId}
                        >
                          Use Manual Transcript
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex gap-4">
                    <Button
                      type="button"
                      leftIcon={<Mic className="w-4 h-4" />}
                      onClick={startRecording}
                      disabled={!currentProjectId}
                    >
                      Start Recording
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      leftIcon={<Upload className="w-4 h-4" />}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={!currentProjectId}
                    >
                      Upload Audio File
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>
                  <p className="text-body-sm text-text-muted">
                    Supported formats: WAV, MP3, OGG, WebM, M4A • Max 25MB • Records directly in browser.
                    Microphone access is prompted by your browser (localhost counts as secure).
                  </p>
                  {!navigator.mediaDevices?.getUserMedia && (
                    <div className="p-3 rounded-lg bg-warning/10 border border-warning/20 text-warning text-body-sm">
                      <strong>⚠ Microphone recording unavailable:</strong> This browser doesn't support microphone access. 
                      Use "Upload Audio File" instead, or try Chrome/Firefox on localhost/HTTPS.
                    </div>
                  )}
                </div>
              )}

              {/* Existing Transcripts */}
              {transcripts.length > 0 && (
                <div className="mt-8 pt-8 border-t border-border-light">
                  <h3 className="text-heading-sm font-semibold text-text-primary mb-4">Previous Recordings</h3>
                  <div className="space-y-3">
                    {transcripts.slice(0, 5).map((t: VoiceTranscript) => (
                      <div key={t.id} className="flex items-center gap-4 p-3 rounded-lg border border-border-light">
                        <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                          <Mic className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-text-primary truncate">
                            {t.corrected_transcript ? 'Corrected transcript' : t.transcript ? 'Transcribed' : 'Processing'}
                          </p>
                          <p className="text-body-sm text-text-muted">
                            {t.duration_seconds ? `${Math.floor(t.duration_seconds / 60)}:${(t.duration_seconds % 60).toString().padStart(2, '0')}` : 'Unknown duration'} • {t.status}
                          </p>
                        </div>
                        <Badge variant={t.status as 'processing' | 'ready' | 'corrected' | 'extracted'} className="text-caption">
                          {t.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {currentProjectId && (
            <div className="text-center">
              <Link to={`/brief-review/${currentProjectId}`}>
                <Button size="lg" variant="outline" rightIcon={<ArrowRight className="w-5 h-5" />}>
                  View Project Brief
                </Button>
              </Link>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export const VoiceBrief: React.FC = () => {
  return <VoiceBriefContent />
}