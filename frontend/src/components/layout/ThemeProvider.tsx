import React, { useEffect } from 'react'
import { ThemeProvider as ThemeContextProvider, useTheme } from '../../contexts/ThemeContext'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <ThemeContextProvider>
      <ThemeInitializer />
      {children}
    </ThemeContextProvider>
  )
}

function ThemeInitializer() {
  const { theme } = useTheme()

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
  }, [theme])

  return null
}