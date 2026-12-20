import { Routes, Route, Navigate } from 'react-router-dom'
import { getUser, homePage } from './api.js'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Patients from './pages/Patients.jsx'
import PatientProfile from './pages/PatientProfile.jsx'
import Followups from './pages/Followups.jsx'
import Appointments from './pages/Appointments.jsx'
import Faqs from './pages/Faqs.jsx'
import Users from './pages/Users.jsx'
import Audit from './pages/Audit.jsx'
import MyRecord from './pages/MyRecord.jsx'
import MyAppointments from './pages/MyAppointments.jsx'

function Protected({ roles, children }) {
  const user = getUser()
  if (!user) return <Navigate to="/login" />
  if (!roles.includes(user.role)) return <Navigate to={homePage(user)} />
  return <Layout user={user}>{children}</Layout>
}

export default function App() {
  const user = getUser()
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Protected roles={['doctor', 'admin']}><Dashboard /></Protected>} />
      <Route path="/patients" element={<Protected roles={['doctor', 'staff']}><Patients /></Protected>} />
      <Route path="/patients/:id" element={<Protected roles={['doctor', 'staff']}><PatientProfile /></Protected>} />
      <Route path="/followups" element={<Protected roles={['doctor', 'staff']}><Followups /></Protected>} />
      <Route path="/appointments" element={<Protected roles={['doctor', 'staff']}><Appointments /></Protected>} />
      <Route path="/faqs" element={<Protected roles={['doctor', 'admin', 'staff', 'patient']}><Faqs /></Protected>} />
      <Route path="/users" element={<Protected roles={['admin']}><Users /></Protected>} />
      <Route path="/audit" element={<Protected roles={['admin']}><Audit /></Protected>} />
      <Route path="/portal" element={<Protected roles={['patient']}><MyRecord /></Protected>} />
      <Route path="/portal/appointments" element={<Protected roles={['patient']}><MyAppointments /></Protected>} />
      <Route path="*" element={<Navigate to={homePage(user)} />} />
    </Routes>
  )
}
