'use client'

import { HomeOverview } from '@/features/home/home-overview'
import { useUserContext } from '@/context/UserContext'

export default function HomePage() {
  const { activeCompanySlug, currentUser } = useUserContext()
  return <HomeOverview key={`${activeCompanySlug}:${currentUser?.id || ''}`} />
}
