"use client"

import { useState, useEffect } from "react"
import { SidebarLayout } from "@/components/layout/sidebar-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export default function SettingsPage() {
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [canvasUrl, setCanvasUrl] = useState("")
  const [saving, setSaving] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [connectingGoogle, setConnectingGoogle] = useState(false)

  useEffect(() => {
    fetchUserInfo()
    checkGoogleConnection()
  }, [])

  // Check for Google OAuth tokens in localStorage
  const checkGoogleConnection = () => {
    const tokens = localStorage.getItem('googleTokens')
    setGoogleConnected(!!tokens)
  }

  const fetchUserInfo = async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include' })
      if (response.ok) {
        const data = await response.json()
        setUser(data)
        setCanvasUrl(data.canvasUrl || "")
      }
    } catch (error) {
      console.error('Failed to fetch user info:', error)
    } finally {
      setLoading(false)
    }
  }

  const disconnectCanvas = async () => {
    try {
      setSaving(true)
      const response = await fetch('/api/canvas/disconnect', {
        method: 'POST',
        credentials: 'include'
      })
      if (response.ok) {
        setUser((prev: any) => ({ ...prev, canvasConnected: false, canvasUrl: null }))
        setCanvasUrl("")
      }
    } catch (error) {
      console.error('Failed to disconnect Canvas:', error)
    } finally {
      setSaving(false)
    }
  }

  const connectGoogle = async () => {
    try {
      setConnectingGoogle(true)
      const response = await fetch('/api/google/oauth')
      const data = await response.json()
      
      if (data.success) {
        window.location.href = data.authUrl
      } else {
        console.error('Failed to generate OAuth URL:', data.error)
      }
    } catch (error) {
      console.error('Google OAuth error:', error)
    } finally {
      setConnectingGoogle(false)
    }
  }

  const disconnectGoogle = () => {
    localStorage.removeItem('googleTokens')
    setGoogleConnected(false)
  }

  if (loading) {
    return (
      <SidebarLayout>
        <div className="p-8">
          <div className="animate-pulse">Loading...</div>
        </div>
      </SidebarLayout>
    )
  }

  return (
    <SidebarLayout>
      <div className="p-8 max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Settings</h1>
        
        <div className="space-y-8">
          {/* Profile Section */}
          <div className="border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Profile</h2>
            <div className="space-y-4">
              <div>
                <Label>Email</Label>
                <Input value={user?.email || ""} disabled />
              </div>
              <div>
                <Label>Member since</Label>
                <Input value={new Date(user?.createdAt).toLocaleDateString() || ""} disabled />
              </div>
            </div>
          </div>

          {/* Canvas Integration */}
          <div className="border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Canvas Integration</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${user?.canvasConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                <span className="text-sm">
                  {user?.canvasConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              
              {user?.canvasConnected && (
                <div>
                  <Label>Canvas URL</Label>
                  <Input value={canvasUrl} disabled />
                  <Button 
                    variant="destructive" 
                    onClick={disconnectCanvas}
                    disabled={saving}
                    className="mt-4"
                  >
                    {saving ? 'Disconnecting...' : 'Disconnect Canvas'}
                  </Button>
                </div>
              )}
              
              {!user?.canvasConnected && (
                <p className="text-sm text-muted-foreground">
                  Go to Dashboard to connect your Canvas account.
                </p>
              )}
            </div>
          </div>

          {/* Google Integration */}
          <div className="border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Google Integration</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${googleConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                <span className="text-sm">
                  {googleConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              
              <p className="text-sm text-muted-foreground">
                Connect your Google account to enable Google Docs integration for assignment drafts.
              </p>
              
              {googleConnected ? (
                <Button 
                  variant="destructive" 
                  onClick={disconnectGoogle}
                  className="mt-4"
                >
                  Disconnect Google
                </Button>
              ) : (
                <Button 
                  onClick={connectGoogle}
                  disabled={connectingGoogle}
                  className="mt-4 bg-blue-400 hover:bg-blue-500 text-white"
                >
                  {connectingGoogle ? 'Connecting...' : 'Connect Google OAuth'}
                </Button>
              )}
            </div>
          </div>

          {/* Logout Section */}
          <div className="border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Account</h2>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Sign out of your account on this device.
              </p>
              
              <Button 
                variant="destructive" 
                onClick={() => {
                  // Clear cookies and redirect to login
                  document.cookie = 'token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
                  window.location.href = '/login';
                }}
                className="mt-4"
              >
                Logout
              </Button>
            </div>
          </div>
        </div>
      </div>
    </SidebarLayout>
  )
} 