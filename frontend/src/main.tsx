import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import App from './App'
import './styles/globals.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <App />
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: 'rgb(var(--bg-primary))',
                color: 'rgb(var(--text-primary))',
                border: '1px solid rgb(var(--border-light))',
                borderRadius: '12px',
                padding: '16px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
              },
              success: {
                iconTheme: {
                  primary: 'rgb(var(--success))',
                  secondary: 'rgb(var(--bg-primary))',
                },
              },
              error: {
                iconTheme: {
                  primary: 'rgb(var(--error))',
                  secondary: 'rgb(var(--bg-primary))',
                },
              },
            }}
          />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>
)