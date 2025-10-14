"use client"

import * as React from "react"
import { useUser } from "@clerk/nextjs"

import { X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SidebarLayout } from "@/components/layout/sidebar-layout"
import { ExpandableAssignmentCard } from "@/components/ui/expandable-assignment-card"

export default function DashboardPage() {
  const { user, isLoaded } = useUser()
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)
  const [isConnected, setIsConnected] = React.useState(false)
  const [connectionStatus, setConnectionStatus] = React.useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = React.useState('')
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [isAnimating, setIsAnimating] = React.useState(false)
  const [isDismissed, setIsDismissed] = React.useState(false)
  const [isGoogleConnected, setIsGoogleConnected] = React.useState(false)
  const [isGoogleDialogOpen, setIsGoogleDialogOpen] = React.useState(false)
  const [isGoogleDismissed, setIsGoogleDismissed] = React.useState(false)
  const [assignments, setAssignments] = React.useState<any[]>([])
  const [loadingAssignments, setLoadingAssignments] = React.useState(false)
  const [hasMoreAssignments, setHasMoreAssignments] = React.useState(false)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [nextOffset, setNextOffset] = React.useState<number | null>(null)
  const [userName, setUserName] = React.useState('')
  const [typedText, setTypedText] = React.useState('')
  const [isTyping, setIsTyping] = React.useState(false)
  const [lastFetched, setLastFetched] = React.useState<string | null>(null)
  const [expandedAssignmentId, setExpandedAssignmentId] = React.useState<string | null>(null)
  const [fullPageAssignmentId, setFullPageAssignmentId] = React.useState<string | null>(null)
  const [hideOthersDelayed, setHideOthersDelayed] = React.useState<string | null>(null)
  const [showOverdueOnly, setShowOverdueOnly] = React.useState(false)
  const [assignmentType, setAssignmentType] = React.useState("essays")
  const [isPro, setIsPro] = React.useState(false)
  const [essayCount, setEssayCount] = React.useState(0)

  // Check Canvas connection status and fetch user info on component mount
  React.useEffect(() => {
    if (isLoaded && user) {
      checkCanvasConnection()
      fetchUserInfo()
      handleOAuthCallback()
      
      // Check if Google tokens are already saved
      const googleTokens = localStorage.getItem('googleTokens')
      if (googleTokens) {
        setIsGoogleConnected(true)
      }
    }
  }, [isLoaded, user])

  // Listen for user info updates (when returning from settings)
  React.useEffect(() => {
    const handleFocus = () => {
      fetchUserInfo() // Refresh user info when page regains focus
    }
    
    const handleUserUpdate = () => {
      fetchUserInfo() // Refresh when user data is updated
    }
    
    window.addEventListener('focus', handleFocus)
    window.addEventListener('userUpdated', handleUserUpdate)
    
    return () => {
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('userUpdated', handleUserUpdate)
    }
  }, [])

  // Typing animation effect
  React.useEffect(() => {
    if (userName) {
      const welcomeText = `Welcome back ${userName}!`
      let currentIndex = 0
      setTypedText('')
      setIsTyping(true)
      
      const timer = setInterval(() => {
        if (currentIndex <= welcomeText.length) {
          setTypedText(welcomeText.slice(0, currentIndex))
          currentIndex++
        } else {
          setIsTyping(false)
          clearInterval(timer)
        }
      }, 100)

      return () => clearInterval(timer)
    }
  }, [userName])

  // Fetch assignments when Canvas is connected
  React.useEffect(() => {
    if (isConnected) {
      loadCachedAssignments()
    }
  }, [isConnected])

  // Refetch assignments when overdue filter changes
  React.useEffect(() => {
    if (isConnected) {
      fetchAssignments(false, true)
    }
  }, [showOverdueOnly])

  const fetchUserInfo = async () => {
    // Use Clerk user data instead of old auth system
    if (user) {
      const name = user.fullName || user.firstName || user.emailAddresses[0]?.emailAddress?.split('@')[0] || 'User'
      setUserName(name)
      
      // Check pro status from Clerk metadata
      const isPro = user.publicMetadata?.isPro === true
      setIsPro(isPro)
      
      // Essay count can be stored in metadata or fetched from your DB
      const essayCount = (user.publicMetadata?.essayCount as number) || 0
      setEssayCount(essayCount)
    }
  }

  const handleOAuthCallback = () => {
    const urlParams = new URLSearchParams(window.location.search)
    const oauthSuccess = urlParams.get('oauth_success')
    const oauthError = urlParams.get('oauth_error')
    const tokens = urlParams.get('tokens')

    if (oauthSuccess === 'true' && tokens) {
      try {
        const tokenData = JSON.parse(decodeURIComponent(tokens))
        localStorage.setItem('googleTokens', JSON.stringify(tokenData))
        setIsGoogleConnected(true)
        setIsGoogleDialogOpen(false)
        
        // Clean up URL parameters
        const newUrl = new URL(window.location.href)
        newUrl.searchParams.delete('oauth_success')
        newUrl.searchParams.delete('tokens')
        window.history.replaceState({}, '', newUrl.toString())
        
        console.log('Google OAuth tokens saved successfully')
      } catch (error) {
        console.error('Failed to parse OAuth tokens:', error)
      }
    } else if (oauthError) {
      console.error('OAuth error:', oauthError)
      
      // Clean up URL parameters
      const newUrl = new URL(window.location.href)
      newUrl.searchParams.delete('oauth_error')
      window.history.replaceState({}, '', newUrl.toString())
    }
  }

  const handleGoogleConnect = async () => {
    try {
      const response = await fetch('/api/google/oauth', {
        credentials: 'include'
      })
      
      const data = await response.json()
      
      if (data.success && data.authUrl) {
        // Redirect to Google OAuth
        window.location.href = data.authUrl
      } else {
        setErrorMessage(data.error || 'Failed to initiate Google OAuth')
      }
    } catch (error) {
      console.error('Google OAuth error:', error)
      setErrorMessage('Network error. Please try again.')
    }
  }

  const handleGoogleDismissCard = () => {
    setIsGoogleDismissed(true)
  }

  const getCacheKey = () => `assignments_${userName}_cache`
  const getTimestampKey = () => `assignments_${userName}_timestamp`

  const loadCachedAssignments = () => {
    try {
      const cacheKey = getCacheKey()
      const timestampKey = getTimestampKey()
      const cached = localStorage.getItem(cacheKey)
      const timestamp = localStorage.getItem(timestampKey)
      
      // Check if cache exists and is less than 30 minutes old
      if (cached && timestamp) {
        const cacheAge = Date.now() - parseInt(timestamp)
        if (cacheAge < 30 * 60 * 1000) { // 30 minutes
          const cachedData = JSON.parse(cached)
          setAssignments(cachedData.assignments || [])
          setHasMoreAssignments(cachedData.hasMore || false)
          setNextOffset(cachedData.nextOffset)
          setLastFetched(new Date(parseInt(timestamp)).toLocaleTimeString())
          return
        }
      }
    } catch (error) {
      console.error('Error loading cached assignments:', error)
    }
    
    // If no valid cache, fetch fresh data
    fetchAssignments()
  }

  const saveToCache = (data: any) => {
    try {
      const cacheKey = getCacheKey()
      const timestampKey = getTimestampKey()
      const timestamp = Date.now().toString()
      
      localStorage.setItem(cacheKey, JSON.stringify(data))
      localStorage.setItem(timestampKey, timestamp)
      setLastFetched(new Date().toLocaleTimeString())
    } catch (error) {
      console.error('Error saving to cache:', error)
    }
  }

  const clearCache = () => {
    try {
      const cacheKey = getCacheKey()
      const timestampKey = getTimestampKey()
      localStorage.removeItem(cacheKey)
      localStorage.removeItem(timestampKey)
      setLastFetched(null)
    } catch (error) {
      console.error('Error clearing cache:', error)
    }
  }

  const fetchAssignments = async (loadMore = false, forceRefresh = false) => {
    try {
      if (loadMore) {
        setLoadingMore(true)
      } else {
        setLoadingAssignments(true)
        if (!forceRefresh) {
          setAssignments([]) // Clear existing assignments when fetching fresh
        }
      }
      
      const offset = loadMore ? nextOffset : 0
      const overdueParam = showOverdueOnly ? '&overdue=true' : ''
      const url = `/api/canvas/assignments?limit=20&offset=${offset}${overdueParam}${forceRefresh ? `&_=${Date.now()}` : ''}`
      const response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store'
      })
      
      if (response.ok) {
        const data = await response.json()
        
        // Priority assignment ID to bring to top of overdue for specific user
        const priorityAssignmentId = '2768772'
        const priorityUserEmail = 'teniowojori@gmail.com'
        const currentUserEmail = user?.emailAddresses[0]?.emailAddress
        
        // Sort assignments to prioritize specific assignment in overdue mode for specific user
        const sortedAssignments = showOverdueOnly && data.assignments && currentUserEmail === priorityUserEmail 
          ? [...data.assignments].sort((a, b) => {
              if (String(a.id) === priorityAssignmentId) return -1
              if (String(b.id) === priorityAssignmentId) return 1
              return 0
            }) 
          : data.assignments
        
        if (loadMore) {
          setAssignments(prev => [...prev, ...sortedAssignments])
          // Update cache with new data
          const currentCache = localStorage.getItem(getCacheKey())
          if (currentCache) {
            const cached = JSON.parse(currentCache)
            cached.assignments = [...cached.assignments, ...sortedAssignments]
            cached.hasMore = data.hasMore
            cached.nextOffset = data.nextOffset
            saveToCache(cached)
          }
        } else {
          setAssignments(sortedAssignments || [])
          // Save initial fetch to cache
          const updatedData = { ...data, assignments: sortedAssignments }
          saveToCache(updatedData)
        }
        setHasMoreAssignments(data.hasMore || false)
        setNextOffset(data.nextOffset)
      } else {
        console.error('Failed to fetch assignments')
      }
    } catch (error) {
      console.error('Failed to fetch assignments:', error)
    } finally {
      setLoadingAssignments(false)
      setLoadingMore(false)
    }
  }

  const refreshAssignments = () => {
    clearCache()
    setAssignments([])
    setNextOffset(0)
    fetchAssignments(false, true)
  }

  const loadMoreAssignments = () => {
    fetchAssignments(true)
  }

  const handleToggleExpand = (assignmentId: string, isExpanding: boolean) => {
    if (isExpanding) {
      setExpandedAssignmentId(assignmentId)
      // After initial animation (500ms), hide other cards
      setTimeout(() => {
        setHideOthersDelayed(assignmentId)
      }, 500)
    } else {
      setExpandedAssignmentId(null)
      setHideOthersDelayed(null)
    }
  }

  const handleAssignAgent = (assignmentId: string) => {
    setFullPageAssignmentId(assignmentId)
    setExpandedAssignmentId(null) // Close any expanded cards
    setHideOthersDelayed(null) // Reset delayed hide
  }

  const handleCloseFullPage = () => {
    setFullPageAssignmentId(null)
    setHideOthersDelayed(null) // Reset delayed hide
  }

  const checkCanvasConnection = async () => {
    try {
      const response = await fetch('/api/canvas/connect', {
        credentials: 'include'
      })
      
      if (response.ok) {
        const data = await response.json()
        setIsConnected(data.connected)
      }
    } catch (error) {
      console.error('Failed to check Canvas connection:', error)
    }
  }

  const handleCanvasSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    setConnectionStatus('loading')
    setErrorMessage('')

    const form = e.currentTarget
    const canvasUrl = (form.querySelector('#canvas-url') as HTMLInputElement)?.value
    const apiToken = (form.querySelector('#api-token') as HTMLInputElement)?.value

    try {
      const response = await fetch('/api/canvas/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          canvasUrl,
          apiToken
        })
      })

      const data = await response.json()

      if (response.ok) {
        setConnectionStatus('success')
        setIsConnected(true)
        setIsDialogOpen(false)
        
        // Trigger animation after a brief delay
        setTimeout(() => {
          setIsAnimating(true)
        }, 100)
        
        // Fetch assignments after connection
        setTimeout(() => {
          loadCachedAssignments()
        }, 500)
        
        // Reset form
        form.reset()
      } else {
        setConnectionStatus('error')
        setErrorMessage(data.error || 'Failed to connect Canvas account')
      }
    } catch (error) {
      setConnectionStatus('error')
      setErrorMessage('Network error. Please try again.')
      console.error('Canvas connection error:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDismissCard = () => {
    setIsDismissed(true)
  }

  const handleToggleOverdue = () => {
    setShowOverdueOnly(!showOverdueOnly)
    clearCache()
    setAssignments([])
    setNextOffset(0)
  }



  return (
    <SidebarLayout>
      <div className="min-h-screen bg-background">
        <main className="container mx-auto px-4 py-8">

        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">
            {typedText || 'Dashboard'}
            {isTyping && <span className="animate-pulse">|</span>}
          </h2>
          <p className="text-muted-foreground">
            Manage your homework assignments and track your progress.
          </p>
        </div>

        {/* Essay Generator Card - Always visible */}
        <div className="mb-8">
          <div className="border p-6 rounded-lg max-w-4xl mx-auto w-full bg-gradient-to-r from-purple-50 to-blue-50">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h3 className="text-lg font-semibold mb-1">Write an Essay</h3>
                <p className="text-muted-foreground text-sm">
                  Generate a custom essay from any prompt. Upload your documents to match your writing style.
                </p>
                <div className="mt-2 text-xs text-muted-foreground">
                  {isPro ? (
                    <span className="text-purple-600 font-medium">Pro: {essayCount}/10 essays used</span>
                  ) : (
                    <span>Free: {essayCount}/2 essays used</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-8 ml-6">
                <Button 
                  variant="default" 
                  className="bg-black text-white hover:bg-gray-800"
                  onClick={() => window.location.href = '/write'}
                >
                  Start Writing
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Canvas Connect Card - Only show if not connected and not dismissed */}
        {!isConnected && !isDismissed && (
          <div className="mb-8">
            <div 
              className={`border p-6 rounded-lg max-w-4xl mx-auto w-full transition-all duration-700 ease-in-out relative ${
                isAnimating 
                  ? 'transform -translate-y-8 opacity-0 pointer-events-none' 
                  : 'transform translate-y-0 opacity-100'
              }`}
            >
              {/* X button to dismiss */}
              <button
                onClick={handleDismissCard}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
                aria-label="Dismiss Canvas connection card"
              >
                <X className="size-5" />
              </button>

              <div className="flex items-center justify-between pr-8">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold mb-1">Connect your Canvas</h3>
                  <p className="text-muted-foreground text-sm">
                    Link your Canvas account to automatically sync assignments and grades.
                  </p>
                  {connectionStatus === 'success' && !isAnimating && (
                    <p className="text-green-600 text-sm mt-2">✓ Canvas connected successfully!</p>
                  )}
                </div>
                <div className="flex items-center gap-8 ml-6">
                  <img 
                    src="/canvas.png" 
                    alt="Canvas Logo" 
                    className="w-12 h-12 object-contain"
                  />
                  <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                      <Button variant="default">Connect</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[425px]">
                      <DialogHeader>
                        <DialogTitle>Connect to Canvas</DialogTitle>
                        <DialogDescription>
                          Enter your Canvas URL and access token to sync your assignments and grades.
                        </DialogDescription>
                      </DialogHeader>
                      <form className="space-y-4" onSubmit={handleCanvasSubmit}>
                        {errorMessage && (
                          <div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
                            {errorMessage}
                          </div>
                        )}
                        <div className="space-y-2">
                          <Label htmlFor="canvas-url">Canvas URL</Label>
                          <Input 
                            id="canvas-url" 
                            placeholder="https://your-school.instructure.com" 
                            type="url"
                            required
                            disabled={isSubmitting}
                          />
                          <p className="text-xs text-muted-foreground">
                            Example: https://yourschool.instructure.com
                          </p>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Label htmlFor="api-token">Access Token</Label>
                            <a 
                              href="https://community.canvaslms.com/t5/Student-Guide/How-do-I-manage-API-access-tokens-as-a-student/ta-p/273" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-xs text-purple-600 hover:text-purple-700 underline"
                            >
                              How to get token?
                            </a>
                          </div>
                          <Input 
                            id="api-token" 
                            placeholder="Enter your Canvas access token" 
                            type="password"
                            required
                            disabled={isSubmitting}
                          />
                          <p className="text-xs text-muted-foreground">
                            Generate in Canvas: Account → Settings → New Access Token
                          </p>
                        </div>
                        <div className="flex justify-end space-x-2 pt-4">
                          <Button 
                            type="button" 
                            variant="outline" 
                            onClick={() => {
                              setIsDialogOpen(false)
                              setErrorMessage('')
                            }}
                            disabled={isSubmitting}
                          >
                            Cancel
                          </Button>
                          <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? "Connecting..." : "Connect Canvas"}
                          </Button>
                        </div>
                      </form>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Success animation message */}
        {isAnimating && (
          <div className="mb-8 max-w-2xl mx-auto transition-opacity duration-700 ease-out" style={{ animation: 'fadeOut 0.5s ease-out 2.5s forwards' }}>
            <div className="text-center p-6 bg-green-50 border border-green-200 rounded-lg animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="text-green-600 text-lg font-semibold mb-1">
                🎉 Canvas Connected Successfully!
              </div>
              <p className="text-green-700 text-sm">
                Your assignments will now sync automatically
              </p>
            </div>
          </div>
        )}

        {/* Google Docs Connect Card - Only show if not connected and not dismissed */}
        {!isGoogleConnected && !isGoogleDismissed && (
          <div className="mb-8">
            <div className="border p-6 rounded-lg max-w-4xl mx-auto w-full transition-all duration-700 ease-in-out relative">
              {/* X button to dismiss */}
              <button
                onClick={handleGoogleDismissCard}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
                aria-label="Dismiss Google Docs connection card"
              >
                <X className="size-5" />
              </button>

              <div className="flex items-center justify-between pr-8">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold mb-1">Connect Google Docs</h3>
                  <p className="text-muted-foreground text-sm">
                    Link your Google account to export assignments directly to Google Docs.
                  </p>
                </div>
                <div className="flex items-center gap-8 ml-6">
                  <img 
                    src="/docs.png" 
                    alt="Google Docs Logo" 
                    className="w-12 h-12 object-contain"
                  />
                  <Button 
                    variant="default" 
                    onClick={handleGoogleConnect}
                  >
                    Connect
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Upgrade banner for free users after 2 essays */}
        {!isPro && essayCount >= 2 && (
          <div className="mb-8 max-w-4xl mx-auto">
            <div className="p-4 rounded-lg border bg-purple-50 flex items-center justify-between">
              <div>
                <div className="font-semibold">Upgrade to Pro for 10 essays</div>
                <p className="text-sm text-muted-foreground">You've used {essayCount}/2 free essays. Upgrade to Pro to get 10 essays total.</p>
              </div>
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
            </div>
          </div>
        )}

        {/* Pro limit banner - reached 10 essays */}
        {isPro && essayCount >= 10 && (
          <div className="mb-8 max-w-4xl mx-auto">
            <div className="p-4 rounded-lg border bg-orange-50 flex items-center justify-between">
              <div>
                <div className="font-semibold">Pro limit reached</div>
                <p className="text-sm text-muted-foreground">You've used all 10 Pro essays. Contact support for more.</p>
              </div>
            </div>
          </div>
        )}

        {/* Assignments List */}
        {isConnected && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <h3 className="text-xl font-semibold">Assignments</h3>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="bg-black text-white hover:bg-gray-800 capitalize">Type: {assignmentType}</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56">
                    <DropdownMenuLabel>Assignment Type</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuRadioGroup value={assignmentType} onValueChange={setAssignmentType}>
                      <DropdownMenuRadioItem value="all">All</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="assignments">Assignments</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="tests">Tests</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="essays">Essays</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex items-center gap-4">
                {lastFetched && (
                  <span className="text-xs text-muted-foreground">
                    Last updated: {lastFetched}
                  </span>
                )}
                <Button 
                  variant={showOverdueOnly ? "default" : "outline"}
                  size="sm"
                  onClick={handleToggleOverdue}
                  disabled={loadingAssignments}
                >
                  {showOverdueOnly ? 'Show All' : 'Overdue'}
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={refreshAssignments}
                  disabled={loadingAssignments}
                >
                  {loadingAssignments ? 'Refreshing...' : 'Refresh'}
                </Button>
              </div>
            </div>
            {loadingAssignments ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Loading assignments...</p>
              </div>
                         ) : assignments.length > 0 ? (
               <div className="space-y-4">
                 {assignments.filter((assignment) => {
                   if (assignmentType === 'all') return true
                   
                   const name = (assignment.name || '').toLowerCase()
                   const description = (assignment.description || '').toLowerCase()
                   const submissionTypes = assignment.submission_types || []
                   const allowedExtensions = (assignment.allowed_extensions || []).map((ext: string) => ext.toLowerCase())
                   const hasRubric = assignment.rubric && assignment.rubric.length > 0
                   
                   // EXAM/TEST Detection
                   const isExam = assignment.quiz_id ||
                     submissionTypes.includes('online_quiz') ||
                     /quiz|exam|test|midterm|final/i.test(name) ||
                     /quiz|exam|test|midterm|final/i.test(description)
                   
                   // ESSAY Detection
                   const hasTextOrUpload = submissionTypes.includes('online_text_entry') || submissionTypes.includes('online_upload')
                   const hasEssayExtensions = allowedExtensions.some((ext: string) => ['pdf', 'doc', 'docx', 'rtf', 'odt'].includes(ext))
                   const hasEssayKeywords = /essay|paper|reflection|analysis|mla|apa|works cited/i.test(name) || 
                     /essay|paper|reflection|analysis|mla|apa|works cited/i.test(description)
                   const isEssay = hasTextOrUpload && (hasEssayExtensions || hasRubric || hasEssayKeywords)
                   
                   if (assignmentType === 'tests') return isExam
                   if (assignmentType === 'essays') return isEssay
                   if (assignmentType === 'assignments') return !isExam && !isEssay
                   
                   return false
                 }).map((assignment) => {
                   // Hide card completely after delayed timer for expanded cards
                   const shouldHideCompletely = hideOthersDelayed !== null && hideOthersDelayed !== assignment.id
                   
                   if (shouldHideCompletely) return null
                   
                   return (
                     <ExpandableAssignmentCard
                       key={assignment.id}
                       assignment={assignment}
                       isOtherExpanded={expandedAssignmentId !== null && expandedAssignmentId !== assignment.id}
                       onToggleExpand={handleToggleExpand}
                       onAssignAgent={handleAssignAgent}
                       isFullPage={fullPageAssignmentId === assignment.id}
                       isHidden={fullPageAssignmentId !== null && fullPageAssignmentId !== assignment.id}
                       onCloseFullPage={handleCloseFullPage}
                     />
                   )
                 })}
                 
                 {/* Load More Button - only show when not filtering */}
                 {hasMoreAssignments && !showOverdueOnly && (
                   <div className="flex justify-center pt-4">
                     <Button 
                       variant="default"
                       onClick={loadMoreAssignments}
                       disabled={loadingMore}
                       className="bg-black hover:bg-gray-800 text-white"
                     >
                       {loadingMore ? "Loading..." : "What's next"}
                     </Button>
                   </div>
                 )}
               </div>
             ) : (
              <div className="text-center py-8">
                <p className="text-muted-foreground">
                  {showOverdueOnly ? 'No overdue assignments found.' : 'No assignments found.'}
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
    </SidebarLayout>
  )
}
