import React, { useState, useRef, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mic, MicOff, Upload, X, FileText, Send, Loader2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Textarea } from '../components/ui/Textarea'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { toast } from 'react-hot-toast'
import { cn } from '../lib/utils'

export const NewBrief: React.FC = () => {
  const navigate = useNavigate()
  const [requestText, setRequestText] = useState('')
  const [title, setTitle] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null)
  const [audioChunks, setAudioChunks] = useState<Blob[]>([])
  const [transcript, setTranscript] = useState('')
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text')

  const queryClient = useQueryClient()
  const [uploading, setUploading] = useState(false)
  const [voiceProjectId, setVoiceProjectId] = useState<string | null>(null)
  const [transcriptId, setTranscriptId] = useState<string | null>(null)
  const speechTranscriptRef = useRef('')
  const recognitionRef = useRef<any>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const analyzeMutation = useMutation({
    mutationFn: async (data: { text: string; title?: string; project_id?: string }) => {
      const response = await api.post('/extraction/analyze', {
        text: data.text,
        title: data.title,
        project_id: data.project_id,
      })
      return response.data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      navigate(`/brief-review/${data.project_id}`)
    },
    onError: () => {
      toast.error('Failed to analyze request. Please try again.')
    },
  })

  const handleAnalyze = useCallback((projectId?: string) => {
    if (!requestText.trim()) {
      toast.error('Please paste a project request first')
      return
    }
    analyzeMutation.mutate({ text: requestText, title: title || undefined, project_id: projectId })
  }, [requestText, title, analyzeMutation])

  // Voice recording handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      speechTranscriptRef.current = ''

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' })
        setAudioBlob(blob)
        stream.getTracks().forEach(track => track.stop())
      }

      setMediaRecorder(recorder)
      setAudioChunks([])
      recorder.start()
      setIsRecording(true)

      // Capture a transcript in the browser as a fallback for when no
      // server-side Whisper provider is configured.
      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognitionCtor) {
        try {
          const recognition = new SpeechRecognitionCtor()
          recognition.continuous = true
          recognition.interimResults = true
          recognition.lang = 'en-US'
          recognition.onresult = (event: any) => {
            let finalText = ''
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              if (event.results[i].isFinal) {
                finalText += event.results[i][0].transcript + ' '
              }
            }
            if (finalText) speechTranscriptRef.current += finalText
          }
          recognition.start()
          recognitionRef.current = recognition
        } catch {
          recognitionRef.current = null
        }
      }

      toast.success('Recording started. Click stop when done.')
    } catch (error) {
      toast.error('Microphone access denied')
    }
  }

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop()
      setIsRecording(false)
      recognitionRef.current?.stop?.()
      recognitionRef.current = null
    }
  }

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      if (file.type && !file.type.startsWith('audio/')) {
        toast.error('Please choose an audio file')
        event.target.value = ''
        return
      }
      setAudioBlob(file)
      toast.success('Audio file selected. Transcription will start after analysis.')
    }
    // Allow choosing the same file again after removing it.
    event.target.value = ''
  }

  const handleTranscribeAndAnalyze = async () => {
    if (!audioBlob) return

    setUploading(true)
    let projectId = voiceProjectId
    let text = ''
    try {
      if (!projectId) {
        const projectResponse = await api.post('/projects', {
          title: title.trim() || `Voice Brief ${new Date().toLocaleDateString()}`,
          original_request: 'Voice brief - transcription in progress',
        })
        projectId = projectResponse.data.id
        setVoiceProjectId(projectId)
        queryClient.invalidateQueries({ queryKey: ['projects'] })
      }

      let activeTranscriptId = transcriptId
      if (!activeTranscriptId) {
        const formData = new FormData()
        formData.append('project_id', projectId as string)
        formData.append('file', audioBlob, 'recording.webm')
        const uploadResponse = await api.post('/voice/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        activeTranscriptId = uploadResponse.data.id
        setTranscriptId(activeTranscriptId)
      }

      const transcriptionResponse = await api.post('/voice/transcribe', {
        transcript_id: activeTranscriptId,
      })
      text =
        transcriptionResponse.data.corrected_transcript ||
        transcriptionResponse.data.transcript ||
        ''
    } catch {
      // No server-side Whisper provider configured - use the browser's
      // speech recognition result captured while recording.
      text = speechTranscriptRef.current.trim()
      if (!text) {
        toast.error('Transcription is unavailable. Check your AI provider key or type the brief below.')
        setUploading(false)
        return
      }
    }

    if (!text.trim()) {
      toast.error('No speech detected. Please record again or type the brief.')
      setUploading(false)
      return
    }

    setTranscript(text)
    setRequestText(text)
    if (projectId) {
      try {
        await api.patch(`/projects/${projectId}`, { original_request: text })
      } catch {
        // The transcript remains usable even if the project update fails.
      }
    }
    toast.success('Audio transcribed. Review the text, then analyze it.')
    setUploading(false)
  }

  const testCases = [
    "Build a modern website quickly. Make it user-friendly and secure. We need it ASAP. Budget is around $5,000.",
    "We need an e-commerce site like Shopify but simpler. Modern design, fast checkout, secure payments. Launch before holiday season. Budget $8k.",
    "Build a dashboard for our sales team. Clean, intuitive, real-time data. Mobile friendly. Integrate with Salesforce. Need it in 6 weeks.",
  ]

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-12 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="text-center mb-12">
              <h1 className="text-display-md font-bold text-text-primary mb-4">Create New Brief</h1>
              <p className="text-body-lg text-text-secondary">
                Paste a client request or record voice notes. We'll extract requirements, flag ambiguities, and generate a structured brief.
              </p>
            </div>

            {/* Input Method Tabs */}
            <div className="mb-8" role="tablist">
              <button
                role="tab"
                aria-selected={inputMode === 'text'}
                onClick={() => setInputMode('text')}
                className={cn(
                  'px-6 py-3 rounded-t-lg font-medium text-body-sm transition-colors',
                  inputMode === 'text'
                    ? 'bg-bg-primary text-text-primary border-b-2 border-accent-gold'
                    : 'text-text-muted hover:text-text-primary'
                )}
              >
                Paste Text
              </button>
              <button
                role="tab"
                aria-selected={inputMode === 'voice'}
                onClick={() => setInputMode('voice')}
                className={cn(
                  'px-6 py-3 rounded-t-lg font-medium text-body-sm transition-colors',
                  inputMode === 'voice'
                    ? 'bg-bg-primary text-text-primary border-b-2 border-accent-gold'
                    : 'text-text-muted hover:text-text-primary'
                )}
              >
                Voice Input
              </button>
            </div>

            {/* Paste Text Panel */}
            {inputMode === 'text' && (
              <Card className="mb-8">
                <div className="space-y-6">
                  <div>
                    <label htmlFor="title" className="label">Brief Title (optional)</label>
                    <input
                      id="title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., E-commerce Website Redesign"
                      className="input"
                    />
                  </div>

                  <div>
                    <label htmlFor="request" className="label">Project Request</label>
                    <Textarea
                      ref={textareaRef}
                      id="request"
                      value={requestText}
                      onChange={(e) => setRequestText(e.target.value)}
                      placeholder={"Paste the client's request here...\n\nExample: \"Build a modern website quickly. Make it user-friendly and secure. We need it ASAP. Budget is around $5,000.\""}
                      rows={10}
                      className="font-mono text-body-sm"
                    />
                    <div className="flex items-center gap-4 text-body-sm text-text-muted">
                      <span>{requestText.length} characters</span>
                      <span>{requestText.split(/\s+/).filter(Boolean).length} words</span>
                    </div>
                  </div>

                  {/* Test case buttons */}
                  <div className="pt-4 border-t border-border-light">
                    <p className="text-body-sm text-text-muted mb-3">Quick test cases:</p>
                    <div className="flex flex-wrap gap-2">
                      {testCases.map((testCase, index) => (
                        <Button
                          key={index}
                          variant="ghost"
                          size="sm"
                          onClick={() => setRequestText(testCase)}
                          className="text-body-sm"
                        >
                          Test Case {index + 1}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Analyze button */}
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => handleAnalyze()}
                    disabled={!requestText.trim() || analyzeMutation.isPending}
                    rightIcon={analyzeMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  >
                    {analyzeMutation.isPending ? 'Analyzing...' : 'Analyze Request'}
                  </Button>
                </div>
              </Card>
            )}

            {/* Voice Input Panel */}
            {inputMode === 'voice' && (
              <Card className="mb-8">
                <div className="space-y-6">
                  {audioBlob && (
                    <div>
                      <label className="label">Recorded Audio</label>
                      <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-lg">
                        <div className="w-12 h-12 rounded-full bg-accent-gold/10 flex items-center justify-center">
                          <FileText className="w-6 h-6 text-accent-gold" />
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-text-primary">Audio recording ready</p>
                          <p className="text-body-sm text-text-muted">
                            {audioBlob.size > 0 ? `${(audioBlob.size / 1024).toFixed(1)} KB` : 'No audio data'}
                          </p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => setAudioBlob(null)}>
                          <X className="w-4 h-4" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  )}

                  {!audioBlob && !isRecording && (
                    <p className="text-body-sm text-text-muted">
                      Record a voice memo or upload an audio file. You can also type the transcript manually after recording.
                    </p>
                  )}

                  {isRecording && (
                    <div className="flex items-center gap-4 p-4 bg-warning/10 border border-warning/20 rounded-lg animate-pulse">
                      <div className="w-3 h-3 rounded-full bg-warning animate-pulse" />
                      <span className="font-medium text-warning">Recording... Click stop when done</span>
                      <Button variant="danger" onClick={stopRecording}>
                        <MicOff className="w-4 h-4 mr-2" />
                        Stop Recording
                      </Button>
                    </div>
                  )}

                  {!isRecording && !transcript && (
                    <div className="flex gap-4">
                      <Button
                        leftIcon={<Mic className="w-4 h-4" />}
                        onClick={startRecording}
                        disabled={isRecording}
                      >
                        Start Recording
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        leftIcon={<Upload className="w-4 h-4" />}
                        onClick={() => fileInputRef.current?.click()}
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
                  )}

                  <div className="space-y-4">
                    <label className="label">Transcript (editable)</label>
                    <Textarea
                      value={transcript}
                      onChange={(e) => setTranscript(e.target.value)}
                      rows={6}
                      placeholder="Type or edit the transcript here..."
                    />
                    <Button
                      variant="secondary"
                      onClick={() => setRequestText(transcript)}
                      className="w-full"
                      disabled={!transcript.trim()}
                    >
                      Use This Transcript
                    </Button>
                  </div>

                  {audioBlob && !transcript && (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={handleTranscribeAndAnalyze}
                      disabled={uploading}
                      rightIcon={uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : undefined}
                    >
                      {uploading ? 'Transcribing audio...' : 'Transcribe Audio'}
                    </Button>
                  )}

                  {transcript && (
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => handleAnalyze(voiceProjectId || undefined)}
                      disabled={analyzeMutation.isPending}
                      rightIcon={analyzeMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                    >
                      {analyzeMutation.isPending ? 'Analyzing...' : 'Analyze Transcript'}
                    </Button>
                  )}
                </div>
              </Card>
            )}

            {/* Tips */}
            <Card variant="default" className="bg-accent-gold/5 border-accent-gold/20">
              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-accent-gold text-lg">💡</span>
                </div>
                <div>
                  <h4 className="font-semibold text-text-primary mb-2">Tips for better results</h4>
                  <ul className="text-body-sm text-text-secondary space-y-1 list-disc list-inside">
                    <li>Include specific details: page counts, features, integrations, deadlines</li>
                    <li>Mention constraints: budget, technology preferences, compliance requirements</li>
                    <li>Note responsibilities: who provides content, design, hosting?</li>
                    <li>Vague terms like "modern", "ASAP", "simple" will be flagged automatically</li>
                  </ul>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}