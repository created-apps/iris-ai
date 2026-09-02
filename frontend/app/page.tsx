'use client'

import { useRole } from '@/hooks/use-role'
import { StudentDashboard } from '@/components/dashboard/student-dashboard'
import { AdminDashboard } from '@/components/dashboard/admin-dashboard'

export default function HomePage() {
  const { role } = useRole()
  return role === 'admin' ? <AdminDashboard /> : <StudentDashboard />
}
