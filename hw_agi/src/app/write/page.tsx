"use client"

import * as React from "react"
import { useUser } from "@clerk/nextjs"
import { useRouter } from "next/navigation"
import { Upload, X, FileText, Loader2, Copy, Download, CheckCircle2 } from "lucide-react"

import { SidebarLayout } from "@/components/layout/sidebar-layout"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"

export default function WritePage() {
  const { user, isLoaded } = useUser()
  const router = useRouter()
  
  const [prompt, setPrompt] = React.useState('')
  const [uploadedDocuments, setUploadedDocuments] = React.useState<File[]>([])
  const [isDragging, setIsDragging] = React.useState(false)
  const [isGenerating, setIsGenerating] = React.useState(false)
  const [generatedEssay, setGeneratedEssay] = React.useState('')
  const [wordCount, setWordCount] = React.useState(0)
  const [aiDetectionScore, setAiDetectionScore] = React.useState('')
  const [error, setError] = React.useState('')
  const [isPro, setIsPro] = React.useState(false)
  const [essayCount, setEssayCount] = React.useState(0)
  const [isEditingEssay, setIsEditingEssay] = React.useState(false)
  const [editedEssay, setEditedEssay] = React.useState('')
  const [copied, setCopied] = React.useState(false)

  const fileInputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (isLoaded && user) {
      const isPro = user.publicMetadata?.isPro === true
      setIsPro(isPro)
      const essayCount = (user.publicMetadata?.essayCount as number) || 0
      setEssayCount(essayCount)
    }
  }, [isLoaded, user])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    handleFiles(files)
  }

  const handleFiles = (files: File[]) => {
    const validFiles = files.filter(file => {
      const extension = file.name.split('.').pop()?.toLowerCase()
      return extension === 'pdf' || extension === 'doc' || extension === 'docx'
    })

    const remainingSlots = 5 - uploadedDocuments.length
    const filesToAdd = validFiles.slice(0, remainingSlots)

    if (filesToAdd.length < validFiles.length) {
      alert('Maximum 5 documents allowed. Only the first files were added.')
    }

    setUploadedDocuments(prev => [...prev, ...filesToAdd])
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const files = Array.from(e.dataTransfer.files)
    handleFiles(files)
  }

  const removeDocument = (index: number) => {
    setUploadedDocuments(prev => prev.filter((_, i) => i !== index))
  }

  const handleGenerateEssay = async () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt for your essay')
      return
    }

    setIsGenerating(true)
    setError('')
    setGeneratedEssay('')

    try {
      const formData = new FormData()
      formData.append('prompt', prompt)
      
      uploadedDocuments.forEach(file => {
        formData.append('documents', file)
      })

      const response = await fetch('/api/essay/generate', {
        method: 'POST',
        credentials: 'include',
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        if (data.code === 'PAYWALL' || data.code === 'PRO_LIMIT') {
          setError(data.error)
          return
        }
        throw new Error(data.error || 'Failed to generate essay')
      }

      setGeneratedEssay(data.essay)
      setWordCount(data.wordCount)
      setAiDetectionScore(data.aiDetectionScore)

      // Increment essay count
      await fetch('/api/user/increment-essay-count', {
        method: 'POST',
        credentials: 'include'
      })

      // Update local essay count
      setEssayCount(prev => prev + 1)

      // Save to localStorage
      const essayId = Date.now().toString()
      const savedEssay = {
        id: essayId,
        prompt: prompt,
        essay: data.essay,
        wordCount: data.wordCount,
        aiDetectionScore: data.aiDetectionScore,
        createdAt: new Date().toISOString()
      }
      
      const existingEssays = JSON.parse(localStorage.getItem('standalone_essays') || '[]')
      existingEssays.unshift(savedEssay)
      localStorage.setItem('standalone_essays', JSON.stringify(existingEssays.slice(0, 20)))

    } catch (error) {
      console.error('Essay generation error:', error)
      setError(error instanceof Error ? error.message : 'Failed to generate essay')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleCopyEssay = async () => {
    const textToCopy = isEditingEssay ? editedEssay : generatedEssay
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const handleDownloadEssay = () => {
    const textToDownload = isEditingEssay ? editedEssay : generatedEssay
    const blob = new Blob([textToDownload], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `essay-${Date.now()}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleLoadToGoogleDocs = async () => {
    try {
      const googleTokens = localStorage.getItem('googleTokens')
      const parsedTokens = googleTokens ? JSON.parse(googleTokens) : null
      
      if (!parsedTokens) {
        alert('Please connect your Google account from the dashboard first')
        return
      }

      const essayContent = isEditingEssay ? editedEssay : generatedEssay
      
      const response = await fetch('/api/google/create-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          title: `Essay - ${new Date().toLocaleDateString()}`,
          content: essayContent,
          googleTokens: parsedTokens
        })
      })

      if (response.ok) {
        const result = await response.json()
        window.open(result.documentUrl, '_blank')
      } else {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create Google Doc')
      }
    } catch (error) {
      console.error('Google Docs error:', error)
      alert(`Error creating Google Doc: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const handleEditEssay = () => {
    setIsEditingEssay(true)
    setEditedEssay(generatedEssay)
  }

  const handleSaveEdit = () => {
    setGeneratedEssay(editedEssay)
    setIsEditingEssay(false)
    setWordCount(editedEssay.trim().split(/\s+/).filter(w => w.length > 0).length)
  }

  const handleCancelEdit = () => {
    setIsEditingEssay(false)
    setEditedEssay('')
  }

  const getLimit = () => isPro ? 10 : 2
  const isLimitReached = essayCount >= getLimit()

  return (
    <SidebarLayout>
      <div className="min-h-screen bg-background">
        <main className="container mx-auto px-4 py-8 max-w-5xl">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Write an Essay</h1>
            <p className="text-muted-foreground">
              Generate a custom essay from your prompt. Upload documents to match your writing style.
            </p>
            <div className="mt-2 text-sm text-muted-foreground">
              {isPro ? (
                <span className="text-purple-600 font-medium">Pro: {essayCount}/{getLimit()} essays used</span>
              ) : (
                <span>Free: {essayCount}/{getLimit()} essays used</span>
              )}
            </div>
          </div>

          {isLimitReached && (
            <div className="mb-6 p-4 rounded-lg border bg-orange-50">
              <div className="font-semibold mb-1">Essay limit reached</div>
              <p className="text-sm text-muted-foreground mb-3">
                {isPro 
                  ? "You've used all 10 Pro essays. Contact support for more."
                  : "You've used all 2 free essays. Upgrade to Pro for 10 essays."}
              </p>
              {!isPro && (
                <Button
                  onClick={async () => {
                    try {
                      const resp = await fetch('/api/payments/checkout', { method: 'POST', credentials: 'include' })
                      const data = await resp.json()
                      if (data.url) window.location.href = data.url
                    } catch {}
                  }}
                  className="bg-black text-white hover:bg-gray-800"
                >
                  Upgrade to Pro
                </Button>
              )}
            </div>
          )}

          {/* Prompt Input */}
          <div className="mb-6">
            <Label htmlFor="prompt" className="text-base font-semibold mb-2 block">
              Essay Prompt
            </Label>
            <Textarea
              id="prompt"
              placeholder="Enter your essay prompt or topic here... (e.g., 'Write a 5-paragraph essay about the impact of social media on society')"
              value={prompt}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setPrompt(e.target.value)}
              className="min-h-[120px] text-base"
              disabled={isLimitReached}
            />
          </div>

          {/* File Upload */}
          <div className="mb-6">
            <Label className="text-base font-semibold mb-2 block">
              Upload Writing Samples (Optional)
            </Label>
            <p className="text-sm text-muted-foreground mb-3">
              Upload up to 5 documents (PDF, DOC, DOCX) to match your writing style and tone.
            </p>
            
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                isDragging ? 'border-primary bg-primary/5' : 'border-gray-300'
              } ${isLimitReached ? 'opacity-50 pointer-events-none' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <Upload className="mx-auto h-12 w-12 text-gray-400 mb-3" />
              <p className="text-sm text-muted-foreground mb-2">
                Drag and drop files here, or click to browse
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadedDocuments.length >= 5 || isLimitReached}
              >
                Choose Files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                multiple
                onChange={handleFileSelect}
                className="hidden"
              />
              <p className="text-xs text-muted-foreground mt-2">
                {uploadedDocuments.length}/5 documents uploaded
              </p>
            </div>

            {/* Uploaded Documents */}
            {uploadedDocuments.length > 0 && (
              <div className="mt-4 space-y-2">
                {uploadedDocuments.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-gray-500" />
                      <div>
                        <p className="text-sm font-medium">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {(file.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeDocument(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Generate Button */}
          <div className="mb-6">
            <Button
              onClick={handleGenerateEssay}
              disabled={isGenerating || !prompt.trim() || isLimitReached}
              className="w-full bg-black text-white hover:bg-gray-800"
              size="lg"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Generating Essay...
                </>
              ) : (
                'Generate Essay'
              )}
            </Button>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          {/* Generated Essay */}
          {generatedEssay && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <Label className="text-base font-semibold">Generated Essay</Label>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <span>{wordCount} words</span>
                  {aiDetectionScore && (
                    <span className="text-green-600 font-medium">
                      AI Detection: {aiDetectionScore}%
                    </span>
                  )}
                </div>
              </div>

              {isEditingEssay ? (
                <div>
                  <Textarea
                    value={editedEssay}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setEditedEssay(e.target.value)}
                    className="min-h-[400px] font-serif text-base leading-relaxed"
                  />
                  <div className="flex gap-2 mt-3">
                    <Button onClick={handleSaveEdit} size="sm">
                      Save Changes
                    </Button>
                    <Button onClick={handleCancelEdit} variant="outline" size="sm">
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className="p-6 bg-white border rounded-lg min-h-[400px] cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={handleEditEssay}
                >
                  <div className="whitespace-pre-wrap font-serif text-base leading-relaxed">
                    {generatedEssay}
                  </div>
                  <p className="text-xs text-muted-foreground mt-4 italic">
                    Click to edit
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-2 mt-4">
                <Button onClick={handleCopyEssay} variant="outline" size="sm">
                  {copied ? (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="mr-2 h-4 w-4" />
                      Copy
                    </>
                  )}
                </Button>
                <Button onClick={handleDownloadEssay} variant="outline" size="sm">
                  <Download className="mr-2 h-4 w-4" />
                  Download
                </Button>
                <Button onClick={handleLoadToGoogleDocs} variant="outline" size="sm">
                  Export to Google Docs
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </SidebarLayout>
  )
}

