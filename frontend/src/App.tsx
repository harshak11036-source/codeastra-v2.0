import React from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from './routes'
import { ApiConfigCheck } from './components/ApiConfigCheck'

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ApiConfigCheck />
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App