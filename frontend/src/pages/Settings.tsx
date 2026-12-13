import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { User, Shield, Key, Bell, Palette, Database, Trash2, Loader2, Save, TestTube, Eye, EyeOff, Copy, CheckCircle, AlertTriangle, Plus } from 'lucide-react'
import { api } from '../lib/api'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Textarea } from '../components/ui/Textarea'
import { Select } from '../components/ui/Select'
import { Header } from '../components/layout/Header'
import { Footer } from '../components/layout/Footer'
import { Header as HeaderComponent } from '../components/layout/Header'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { toast } from 'react-hot-toast'
import { cn } from '../lib/utils'
import { AI_PROVIDERS } from '../lib/constants'
import type { AIProviderKey, AIProviderInfo, User as UserType } from '../types'
import { DeveloperSettings } from './DeveloperSettings'

export const ClientSettings: React.FC = () => {
  const { user, refreshUser } = useAuth()
  const { theme, setTheme } = useTheme()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'ai-keys' | 'notifications' | 'appearance' | 'danger'>('profile')
  const [profileData, setProfileData] = useState({ full_name: '', company: '' })
  const [passwordData, setPasswordData] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showAddKeyModal, setShowAddKeyModal] = useState(false)

  useEffect(() => {
    if (user) {
      setProfileData({ full_name: user.full_name || '', company: user.company || '' })
    }
  }, [user])

  const { data: aiKeys = [] } = useQuery({
    queryKey: ['ai-provider-keys'],
    queryFn: async () => {
      const response = await api.get('/ai-providers/keys')
      return response.data
    },
  })

  const updateProfileMutation = useMutation({
    mutationFn: async (data: { full_name: string; company: string }) => {
      const response = await api.patch('/auth/me', data)
      return response.data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['auth'] })
      refreshUser()
      toast.success('Profile updated')
    },
  })

  const changePasswordMutation = useMutation({
    mutationFn: async (data: { current_password: string; new_password: string }) => {
      const response = await api.post('/auth/change-password', data)
      return response.data
    },
    onSuccess: (data) => {
      // The backend rotates the token version and returns a fresh pair;
      // without storing them the user would be signed out on the next call.
      if (data.access_token) {
        localStorage.setItem('access_token', data.access_token)
        api.defaults.headers.common['Authorization'] = `Bearer ${data.access_token}`
      }
      if (data.refresh_token) {
        localStorage.setItem('refresh_token', data.refresh_token)
      }
      setPasswordData({ current_password: '', new_password: '', confirm_password: '' })
      toast.success('Password changed. Other sessions were signed out.')
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Could not change password')
    },
  })

  const handlePasswordSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (passwordData.new_password.length < 8) {
      toast.error('New password must be at least 8 characters')
      return
    }
    if (passwordData.new_password !== passwordData.confirm_password) {
      toast.error('New passwords do not match')
      return
    }
    changePasswordMutation.mutate({
      current_password: passwordData.current_password,
      new_password: passwordData.new_password,
    })
  }

  const addKeyMutation = useMutation({
    mutationFn: async (data: { provider: string; api_key: string; is_default: boolean }) => {
      const response = await api.post('/ai-providers/keys', data)
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-provider-keys'] })
      toast.success('API key added')
    },
  })

  const testKeyMutation = useMutation({
    mutationFn: async ({ provider, api_key }: { provider: string; api_key: string }) => {
      const response = await api.post('/ai-providers/test', { provider, api_key })
      return response.data
    },
    onSuccess: (data) => {
      if (data.success) {
        toast.success(`Connection successful! Models: ${data.models.join(', ')}`)
      } else {
        toast.error(data.message)
      }
    },
  })

  const deleteKeyMutation = useMutation({
    mutationFn: async (provider: string) => {
      await api.delete(`/ai-providers/keys/${provider}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-provider-keys'] })
      toast.success('API key deleted')
    },
  })

  const updateKeyMutation = useMutation({
    mutationFn: async (data: { provider: string; model: string }) => {
      const response = await api.patch(`/ai-providers/keys/${data.provider}`, { model: data.model })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-provider-keys'] })
      toast.success('Model updated')
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Could not update model')
    },
  })

  const deleteAccountMutation = useMutation({
    mutationFn: async () => {
      await api.delete('/auth/me')
    },
    onSuccess: () => {
      toast.success('Account deleted')
      // Redirect to home
      window.location.href = '/'
    },
  })

  const tabs = [
    { value: 'profile', label: 'Profile', icon: User },
    { value: 'security', label: 'Security', icon: Shield },
    { value: 'ai-keys', label: 'AI Providers', icon: Key },
    { value: 'notifications', label: 'Notifications', icon: Bell },
    { value: 'appearance', label: 'Appearance', icon: Palette },
    { value: 'danger', label: 'Danger Zone', icon: AlertTriangle },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      <Header />
      
      <main className="flex-1 py-8">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-display-md font-bold text-text-primary mb-2">Settings</h1>
            <p className="text-body text-text-muted">Manage your account, API keys, and preferences</p>
          </div>

          {/* Tabs */}
          <div className="mb-8" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                role="tab"
                aria-selected={activeTab === tab.value}
                onClick={() => setActiveTab(tab.value as any)}
                className={cn(
                  'px-4 py-3 rounded-lg font-medium text-body-sm transition-colors',
                  activeTab === tab.value
                    ? 'bg-bg-primary text-text-primary border border-accent-gold shadow-sm'
                    : 'text-text-muted hover:bg-bg-tertiary hover:text-text-primary'
                )}
              >
                <tab.icon className="w-4 h-4 mr-2 inline" />
                {tab.label}
              </button>
            ))}
          </div>

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <Card>
              <div className="p-6">
                <h2 className="text-heading-md font-semibold text-text-primary mb-6">Profile Information</h2>
                <form onSubmit={(e) => { e.preventDefault(); updateProfileMutation.mutate(profileData) }} className="space-y-6">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 rounded-full bg-accent-gold/10 flex items-center justify-center text-accent-gold font-bold text-2xl flex-shrink-0">
                      {user?.full_name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-heading-lg font-semibold text-text-primary">{user?.full_name || 'Unnamed'}</h3>
                      <p className="text-body text-text-muted">{user?.email}</p>
                      <p className="text-body-sm text-text-muted mt-1">Role: {user?.role}</p>
                    </div>
                  </div>
                  <Input
                    label="Full Name"
                    value={profileData.full_name}
                    onChange={(e) => setProfileData({ ...profileData, full_name: e.target.value })}
                    placeholder="Your name"
                  />
                  <Input
                    label="Company (optional)"
                    value={profileData.company}
                    onChange={(e) => setProfileData({ ...profileData, company: e.target.value })}
                    placeholder="Company name"
                  />
                  <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
                    <Button type="submit" variant="primary" disabled={updateProfileMutation.isPending}>
                      {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>
                </form>
              </div>
            </Card>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <Card>
              <div className="p-6">
                <div className="flex items-start gap-3 mb-6">
                  <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center flex-shrink-0">
                    <Shield className="w-5 h-5 text-accent-gold" />
                  </div>
                  <div>
                    <h2 className="text-heading-md font-semibold text-text-primary">Change Password</h2>
                    <p className="text-body-sm text-text-muted mt-1">
                      Changing your password signs out every other session.
                    </p>
                  </div>
                </div>
                <form onSubmit={handlePasswordSubmit} className="space-y-6 max-w-lg">
                  <Input
                    label="Current Password"
                    type="password"
                    autoComplete="current-password"
                    value={passwordData.current_password}
                    onChange={(e) => setPasswordData({ ...passwordData, current_password: e.target.value })}
                    placeholder="Enter your current password"
                    required
                  />
                  <Input
                    label="New Password"
                    type="password"
                    autoComplete="new-password"
                    value={passwordData.new_password}
                    onChange={(e) => setPasswordData({ ...passwordData, new_password: e.target.value })}
                    placeholder="At least 8 characters"
                    minLength={8}
                    required
                  />
                  <Input
                    label="Confirm New Password"
                    type="password"
                    autoComplete="new-password"
                    value={passwordData.confirm_password}
                    onChange={(e) => setPasswordData({ ...passwordData, confirm_password: e.target.value })}
                    placeholder="Repeat the new password"
                    minLength={8}
                    required
                  />
                  <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={changePasswordMutation.isPending || !passwordData.current_password || !passwordData.new_password}
                    >
                      {changePasswordMutation.isPending ? 'Updating...' : 'Update Password'}
                    </Button>
                  </div>
                </form>
              </div>
            </Card>
          )}

          {/* AI Providers Tab */}
          {activeTab === 'ai-keys' && (
            <div className="space-y-6">
              <Card>
                <div className="p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-heading-md font-semibold text-text-primary">Your API Keys</h2>
                    <Button variant="outline" onClick={() => setShowAddKeyModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
                      Add API Key
                    </Button>
                  </div>

                  {aiKeys.length === 0 ? (
                    <div className="text-center py-12">
                      <Key className="w-12 h-12 mx-auto text-border-light mb-4" />
                      <h3 className="text-heading-md font-semibold text-text-primary mb-2">No API keys configured</h3>
                      <p className="text-body text-text-muted mb-4">Add your own API keys to use preferred AI models. Keys are encrypted at rest.</p>
                      <Button onClick={() => setShowAddKeyModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
                        Add Your First Key
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {AI_PROVIDERS.map((providerInfo) => {
                        const key = aiKeys.find((k: AIProviderKey) => k.provider === providerInfo.id)
                        return (
                          <div key={providerInfo.id} className="p-4 rounded-lg border border-border-light bg-bg-tertiary/50">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                                  <Key className="w-5 h-5" />
                                </div>
                                <div>
                                  <h3 className="font-semibold text-text-primary">{providerInfo.name}</h3>
                                  <p className="text-body-sm text-text-muted">{providerInfo.models.join(', ')}</p>
                                </div>
                              </div>
                              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
                                {key ? (
                                  <>
                                    <Badge variant="confirmed" className="text-caption" dot>
                                      Connected
                                    </Badge>
                                    <span className="font-mono text-body-sm text-text-muted">{key.masked_key}</span>
                                    {providerInfo.models.length > 0 && (
                                      <div className="w-full sm:w-48">
                                        <Select
                                          label="Model"
                                          value={key.model || providerInfo.defaultModel}
                                          onChange={(model) => updateKeyMutation.mutate({ provider: providerInfo.id, model })}
                                          options={providerInfo.models.map(m => ({ value: m, label: m }))}
                                          placeholder="Select model"
                                          className="w-full"
                                        />
                                        {key.model && (
                                          <p className="text-xs text-text-muted mt-1">Using: {key.model}</p>
                                        )}
                                        {!key.model && (
                                          <p className="text-xs text-text-muted mt-1">Default: {providerInfo.defaultModel}</p>
                                        )}
                                      </div>
                                    )}
                                    <Button variant="ghost" size="sm" onClick={() => deleteKeyMutation.mutate(providerInfo.id)}>
                                      <Trash2 className="w-4 h-4 text-error" />
                                    </Button>
                                  </>
                                ) : (
                                  <Button variant="outline" size="sm" onClick={() => setShowAddKeyModal(true)}>
                                    <Plus className="w-4 h-4 mr-2" />
                                    Add Key
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </Card>

              {/* Provider Info */}
              <Card>
                <div className="p-6">
                  <h3 className="text-heading-md font-semibold text-text-primary mb-4">Supported Providers</h3>
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {AI_PROVIDERS.map((provider) => (
                      <Card key={provider.id} variant="interactive" className="p-4">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-10 h-10 rounded-lg bg-accent-gold/10 flex items-center justify-center text-accent-gold">
                            <Key className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-semibold text-text-primary">{provider.name}</h4>
                            <p className="text-body-sm text-text-muted">{provider.models.join(', ')}</p>
                          </div>
                        </div>
                        <p className="text-body-sm text-text-muted">{provider.description}</p>
                        <a href={provider.docs_url} target="_blank" rel="noopener noreferrer" className="text-body-sm text-accent-gold hover:underline mt-2 inline-block">
                          View Docs →
                        </a>
                      </Card>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <Card>
              <div className="p-6">
                <h2 className="text-heading-md font-semibold text-text-primary mb-6">Notification Preferences</h2>
                <div className="space-y-4">
                  {[
                    { id: 'email_brief_updates', label: 'Brief Updates', description: 'Get notified when briefs are updated or completed' },
                    { id: 'email_client_answers', label: 'Client Answers', description: 'Receive email when clients answer questionnaires' },
                    { id: 'email_consultation_requests', label: 'Consultation Requests', description: 'Get notified of new consultation bookings' },
                    { id: 'email_maintenance_reminders', label: 'Maintenance Reminders', description: 'Receive reminders for scheduled maintenance' },
                    { id: 'email_weekly_digest', label: 'Weekly Digest', description: 'Weekly summary of your briefs and activity' },
                    { id: 'push_notifications', label: 'Push Notifications', description: 'Browser push notifications for real-time updates' },
                  ].map((notification) => (
                    <div key={notification.id} className="flex items-center justify-between p-4 rounded-lg border border-border-light">
                      <div>
                        <h4 className="font-medium text-text-primary">{notification.label}</h4>
                        <p className="text-body-sm text-text-muted">{notification.description}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" defaultChecked />
                        <div className="w-11 h-6 bg-border-light peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-accent-gold/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-gold"></div>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}

          {/* Appearance Tab */}
          {activeTab === 'appearance' && (
            <div className="space-y-6">
              <Card>
                <div className="p-6">
                  <h2 className="text-heading-md font-semibold text-text-primary mb-6">Theme</h2>
                  <div className="grid md:grid-cols-3 gap-4">
                    {[
                      { value: 'light', label: 'Light', icon: '☀️', description: 'Clean, warm light mode' },
                      { value: 'dark', label: 'Dark', icon: '🌙', description: 'Easy on the eyes at night' },
                      { value: 'system', label: 'System', icon: '💻', description: 'Match your OS preference' },
                    ].map((themeOption) => (
                      <Button
                        key={themeOption.value}
                        variant={theme === themeOption.value ? 'primary' : 'outline'}
                        className="h-24 p-6 flex flex-col items-center gap-3 text-left"
                        onClick={() => setTheme(themeOption.value as 'light' | 'dark')}
                      >
                        <span className="text-3xl">{themeOption.icon}</span>
                        <span className="font-medium text-text-primary">{themeOption.label}</span>
                        <span className="text-body-sm text-text-muted">{themeOption.description}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              </Card>

              <Card>
                <div className="p-6">
                  <h2 className="text-heading-md font-semibold text-text-primary mb-6">Density</h2>
                  <div className="grid md:grid-cols-3 gap-4">
                    {[
                      { value: 'comfortable', label: 'Comfortable', description: 'Spacious with generous padding' },
                      { value: 'compact', label: 'Compact', description: 'More content on screen' },
                      { value: 'cozy', label: 'Cozy', description: 'Balanced spacing' },
                    ].map((density) => (
                      <Button
                        key={density.value}
                        variant="outline"
                        className="h-24 p-6 flex flex-col items-center gap-3 text-left"
                      >
                        <span className="font-medium text-text-primary">{density.label}</span>
                        <span className="text-body-sm text-text-muted">{density.description}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* Danger Zone Tab */}
          {activeTab === 'danger' && (
            <Card className="border-error/20">
              <div className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-lg bg-error/10 flex items-center justify-center text-error">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-heading-md font-semibold text-text-primary">Danger Zone</h2>
                    <p className="text-body text-text-muted">Irreversible actions. Proceed with caution.</p>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="p-4 rounded-lg border border-border-light bg-error/5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-error">Delete Account</h3>
                        <p className="text-body-sm text-text-muted">Permanently delete your account and all associated data. This cannot be undone.</p>
                      </div>
                      <Button
                        variant="danger"
                        onClick={() => setShowDeleteModal(true)}
                        disabled={deleteAccountMutation.isPending}
                      >
                        {deleteAccountMutation.isPending ? 'Deleting...' : 'Delete Account'}
                      </Button>
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border border-border-light">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-text-primary">Export All Data</h3>
                        <p className="text-body-sm text-text-muted">Download a complete archive of your briefs, settings, and activity.</p>
                      </div>
                      <Button variant="outline">
                        <Database className="w-4 h-4 mr-2" />
                        Export Data
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Add Key Modal */}
          <Modal
            isOpen={showAddKeyModal}
            onClose={() => setShowAddKeyModal(false)}
            title="Add API Key"
          >
            <AddKeyModal
              onClose={() => setShowAddKeyModal(false)}
              providers={AI_PROVIDERS}
              onAdd={(data) => {
                addKeyMutation.mutate(data)
                setShowAddKeyModal(false)
              }}
              isPending={addKeyMutation.isPending}
            />
          </Modal>

          {/* Delete Account Modal */}
          <Modal
            isOpen={showDeleteModal}
            onClose={() => setShowDeleteModal(false)}
            title="Delete Account"
            description="This action is irreversible. All your briefs, API keys, and data will be permanently deleted."
          >
            <div className="space-y-4">
              <p className="text-body text-text-secondary">
                Please type "DELETE" to confirm you want to permanently delete your account.
              </p>
              <Input
                label="Confirmation"
                placeholder="Type DELETE to confirm"
                onChange={(e) => {}}
              />
              <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
                <Button variant="ghost" onClick={() => setShowDeleteModal(false)}>
                  Cancel
                </Button>
                <Button variant="danger" onClick={() => deleteAccountMutation.mutate()} disabled={deleteAccountMutation.isPending}>
                  {deleteAccountMutation.isPending ? 'Deleting...' : 'Delete Account Permanently'}
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      </main>

      <Footer />
    </div>
  )
}

// AddKeyModal component
const AddKeyModal: React.FC<{
  onClose: () => void
  providers: typeof AI_PROVIDERS
  onAdd: (data: { provider: string; api_key: string; model?: string; is_default: boolean }) => void
  isPending: boolean
}> = ({ onClose, providers, onAdd, isPending }) => {
  const [selectedProvider, setSelectedProvider] = useState<string>('')
  const [apiKey, setApiKey] = useState('')
  const [selectedModel, setSelectedModel] = useState<string>('')
  const [showKey, setShowKey] = useState(false)
  const [isDefault, setIsDefault] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; models: string[] } | null>(null)

  const providerInfo = providers.find(p => p.id === selectedProvider)

  const handleTest = async () => {
    if (!selectedProvider || !apiKey) return
    try {
      const response = await api.post('/ai-providers/test', { provider: selectedProvider, api_key: apiKey })
      setTestResult(response.data)
      if (response.data.models.length > 0 && !selectedModel) {
        setSelectedModel(response.data.models[0])
      }
    } catch {
      setTestResult({ success: false, message: 'Test failed', models: [] })
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); onAdd({ provider: selectedProvider, api_key: apiKey, model: selectedModel || undefined, is_default: isDefault }); onClose() }} className="space-y-6">
      <Select
        label="Provider"
        value={selectedProvider}
        onChange={(value) => {
          setSelectedProvider(value)
          const p = providers.find(pr => pr.id === value)
          if (p) setSelectedModel(p.defaultModel)
          setTestResult(null)
        }}
        options={providers.map(p => ({ value: p.id, label: p.name }))}
        placeholder="Select AI provider"
        required
      />
      {providerInfo && providerInfo.models.length > 0 && (
        <Select
          label="Model"
          value={selectedModel}
          onChange={setSelectedModel}
          options={providerInfo.models.map(m => ({ value: m, label: m }))}
          placeholder="Select model (auto-detected on test)"
        />
      )}
      <div className="relative">
        <Input
          type={showKey ? 'text' : 'password'}
          label="API Key"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Enter your API key"
          required
        />
        <button
          type="button"
          onClick={() => setShowKey(!showKey)}
          className="absolute right-3 top-[38px] text-text-muted hover:text-text-primary"
        >
          {showKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
        </button>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          id="is-default"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
          className="checkbox"
        />
        <label htmlFor="is-default" className="font-medium text-text-primary cursor-pointer">
          Set as default provider
        </label>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" type="button" onClick={handleTest} disabled={!selectedProvider || !apiKey}>
          <TestTube className="w-4 h-4 mr-2" />
          Test Connection
        </Button>
        {testResult && (
          <Badge variant={testResult.success ? 'confirmed' : 'missing'} className="flex-1 text-caption">
            {testResult.success ? `Connected! ${testResult.models.length} models available` : testResult.message}
          </Badge>
        )}
      </div>
      <div className="flex gap-3 justify-end pt-4 border-t border-border-light">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={isPending || !selectedProvider || !apiKey}>
          {isPending ? 'Adding...' : 'Add Key'}
        </Button>
      </div>
    </form>
  )
}

export const Settings: React.FC = () => {
  const { user } = useAuth()

  if (user?.role === 'developer') {
    return <DeveloperSettings />
  }

  return <ClientSettings />
}

export default Settings