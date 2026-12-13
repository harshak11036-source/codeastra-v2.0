import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth, homePathForRole, AccountType } from './contexts/AuthContext'

// Public pages
const Home = React.lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })))
const Features = React.lazy(() => import('./pages/Features').then((m) => ({ default: m.Features })))
const Pricing = React.lazy(() => import('./pages/Pricing').then((m) => ({ default: m.Pricing })))
const About = React.lazy(() => import('./pages/About').then((m) => ({ default: m.About })))
const Contact = React.lazy(() => import('./pages/Contact').then((m) => ({ default: m.Contact })))
const Login = React.lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })))
const PublicQuestionnaire = React.lazy(() => import('./pages/ClientQuestions').then((m) => ({ default: m.PublicQuestionnaire })))
const ClientPortal = React.lazy(() => import('./pages/ClientPortal').then((m) => ({ default: m.ClientPortal })))

// Protected pages
const Dashboard = React.lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const AdminDashboard = React.lazy(() => import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })))
const DeveloperDashboard = React.lazy(() => import('./pages/DeveloperDashboard').then((m) => ({ default: m.DeveloperDashboard })))
const NewBrief = React.lazy(() => import('./pages/NewBrief').then((m) => ({ default: m.NewBrief })))
const BriefReview = React.lazy(() => import('./pages/BriefReview').then((m) => ({ default: m.BriefReview })))
const ClientQuestions = React.lazy(() => import('./pages/ClientQuestions').then((m) => ({ default: m.ClientQuestions })))
const ChecklistDocument = React.lazy(() => import('./pages/ChecklistDocument').then((m) => ({ default: m.ChecklistDocument })))
const DeveloperEstimate = React.lazy(() => import('./pages/DeveloperEstimate').then((m) => ({ default: m.DeveloperEstimate })))
const Consultation = React.lazy(() => import('./pages/Consultation').then((m) => ({ default: m.Consultation })))
const VoiceBrief = React.lazy(() => import('./pages/VoiceBrief').then((m) => ({ default: m.VoiceBrief })))
const Estimator = React.lazy(() => import('./pages/Estimator').then((m) => ({ default: m.Estimator })))
const FeedbackPage = React.lazy(() => import('./pages/Feedback').then((m) => ({ default: m.FeedbackPage })))
const Chat = React.lazy(() => import('./pages/Chat').then((m) => ({ default: m.Chat })))
const Maintenance = React.lazy(() => import('./pages/Maintenance').then((m) => ({ default: m.Maintenance })))
const DomainExplorer = React.lazy(() => import('./pages/DomainExplorer').then((m) => ({ default: m.DomainExplorer })))
const Settings = React.lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))

const LoadingScreen: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-12 w-12 border-4 border-accent-gold border-t-transparent" />
  </div>
)

interface RoleRouteProps {
  children: React.ReactNode
  roles: AccountType[]
}

/**
 * Guards a page by account role. Admins have company-wide access to every
 * client page, but developer and admin workspaces stay separate because they
 * use different login entities and tokens.
 */
const RoleRoute: React.FC<RoleRouteProps> = ({ children, roles }) => {
  const { user, isAuthenticated, loading } = useAuth()

  if (loading) return <LoadingScreen />

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: window.location.pathname }} />
  }

  if (!roles.includes(user.role)) {
    return <Navigate to={homePathForRole(user.role)} replace />
  }

  return <>{children}</>
}

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, loading } = useAuth()

  if (loading) return <LoadingScreen />

  if (isAuthenticated) {
    return <Navigate to={homePathForRole(user?.role)} replace />
  }

  return <>{children}</>
}

// Client pages are available to clients and admins (owner sees everything).
const clientRoles: AccountType[] = ['client', 'admin']

export const AppRoutes: React.FC = () => {
  return (
    <React.Suspense fallback={<LoadingScreen />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Home />} />
        <Route path="/features" element={<Features />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/questionnaire/:shareToken" element={<PublicQuestionnaire />} />
        <Route path="/client-portal" element={<ClientPortal />} />

        {/* Role-specific workspaces */}
        <Route
          path="/admin"
          element={
            <RoleRoute roles={['admin']}>
              <AdminDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/developer"
          element={
            <RoleRoute roles={['developer']}>
              <DeveloperDashboard />
            </RoleRoute>
          }
        />

        {/* Client pages */}
        <Route
          path="/dashboard/*"
          element={
            <RoleRoute roles={clientRoles}>
              <Dashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/new-brief"
          element={
            <RoleRoute roles={clientRoles}>
              <NewBrief />
            </RoleRoute>
          }
        />
        <Route
          path="/brief-review/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <BriefReview />
            </RoleRoute>
          }
        />
        <Route
          path="/client-questions/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <ClientQuestions />
            </RoleRoute>
          }
        />
        <Route
          path="/checklist/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <ChecklistDocument />
            </RoleRoute>
          }
        />
        <Route
          path="/developer-estimate/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <DeveloperEstimate />
            </RoleRoute>
          }
        />
        <Route
          path="/consultation/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <Consultation />
            </RoleRoute>
          }
        />
        <Route
          path="/voice-brief"
          element={
            <RoleRoute roles={clientRoles}>
              <VoiceBrief />
            </RoleRoute>
          }
        />
        <Route
          path="/voice-brief/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <VoiceBrief />
            </RoleRoute>
          }
        />
        <Route
          path="/estimator/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <Estimator />
            </RoleRoute>
          }
        />
        <Route
          path="/feedback"
          element={
            <RoleRoute roles={clientRoles}>
              <FeedbackPage />
            </RoleRoute>
          }
        />
        <Route
          path="/chat"
          element={
            <RoleRoute roles={clientRoles}>
              <Chat />
            </RoleRoute>
          }
        />
        <Route
          path="/chat/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <Chat />
            </RoleRoute>
          }
        />
        <Route
          path="/maintenance"
          element={
            <RoleRoute roles={clientRoles}>
              <Maintenance />
            </RoleRoute>
          }
        />
        <Route
          path="/maintenance/:projectId"
          element={
            <RoleRoute roles={clientRoles}>
              <Maintenance />
            </RoleRoute>
          }
        />
        <Route
          path="/domain-explorer"
          element={
            <RoleRoute roles={clientRoles}>
              <DomainExplorer />
            </RoleRoute>
          }
        />

        {/* Shared account settings (client, developer, admin) */}
        <Route
          path="/settings"
          element={
            <RoleRoute roles={['client', 'developer', 'admin']}>
              <Settings />
            </RoleRoute>
          }
        />

        {/* Redirects */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </React.Suspense>
  )
}
