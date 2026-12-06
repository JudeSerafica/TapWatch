import { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { SidebarProvider } from './context/SidebarContext'
import { useAuth } from './context/useAuth'
import { Capacitor } from '@capacitor/core'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient'
import SplashScreen from './components/SplashScreen'
import AdminLayout from './components/AdminLayout'
import OfflineIndicator from './components/OfflineIndicator'
import ErrorBoundary from './components/ErrorBoundary'
import SuspendedScreen from './components/SuspendedScreen'
import UpdateBanner from './components/UpdateBanner'
import { Skeleton } from './components/ui/skeleton'

// ─── Per-route skeleton fallbacks ────────────────────────────────────────────
// Each skeleton closely mirrors the layout of the page it represents so the
// user never sees a generic "wrong-page" loading state.

/* Shared shell pieces */
function SkeletonTopBar({ showSidebar = false }) {
  return (
    <div className="h-14 md:h-16 bg-white border-b border-gray-100 flex items-center px-4 md:px-6 gap-3 flex-shrink-0">
      {showSidebar && <Skeleton className="w-7 h-7 rounded-lg md:hidden" />}
      <Skeleton className="h-5 w-32 rounded-lg" />
      <div className="ml-auto flex items-center gap-2">
        <Skeleton className="w-8 h-8 rounded-full" />
        <Skeleton className="w-8 h-8 rounded-full" />
      </div>
    </div>
  )
}

function SkeletonResidentSidebar() {
  return (
    <div className="hidden md:flex flex-col gap-3 w-64 bg-white border-r border-gray-100 p-4 flex-shrink-0 min-h-screen">
      <div className="flex items-center gap-3 px-2 py-3 mb-2">
        <Skeleton className="w-9 h-9 rounded-xl" />
        <Skeleton className="h-5 w-24 rounded" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2.5 rounded-xl">
          <Skeleton className="w-5 h-5 rounded" />
          <Skeleton className="h-4 rounded" style={{ width: `${50 + i * 10}%` }} />
        </div>
      ))}
    </div>
  )
}

function SkeletonAdminSidebar() {
  return (
    <div className="hidden md:flex flex-col gap-2 w-60 bg-[#0f1729] p-4 flex-shrink-0 min-h-screen">
      <div className="flex items-center gap-3 px-2 py-4 mb-2">
        <Skeleton className="w-9 h-9 rounded-xl bg-white/10" />
        <Skeleton className="h-5 w-24 rounded bg-white/10" />
      </div>
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5 rounded-xl">
          <Skeleton className="w-4 h-4 rounded bg-white/10" />
          <Skeleton className="h-3.5 rounded bg-white/10" style={{ width: `${45 + i * 7}%` }} />
        </div>
      ))}
    </div>
  )
}

/* ── Auth pages (login / signup / forgot-password etc.) */
function SkeletonAuthPage() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-sm w-full max-w-md p-8 space-y-5">
        <div className="flex flex-col items-center gap-3 mb-2">
          <Skeleton className="w-14 h-14 rounded-2xl" />
          <Skeleton className="h-6 w-40 rounded" />
          <Skeleton className="h-4 w-56 rounded" />
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3.5 w-20 rounded" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        ))}
        <Skeleton className="h-11 w-full rounded-xl mt-2" />
        <Skeleton className="h-4 w-48 mx-auto rounded" />
      </div>
    </div>
  )
}

/* ── Resident Dashboard */
function SkeletonResidentDashboard() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <SkeletonResidentSidebar />
      <div className="flex-1 flex flex-col">
        <SkeletonTopBar showSidebar />
        <div className="p-4 md:p-8 space-y-4 md:space-y-6">
          {/* Hero card */}
          <Skeleton className="h-40 md:h-44 w-full rounded-2xl" />
          {/* Quick actions 2×2 */}
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          {/* My Reports counters */}
          <div className="bg-white rounded-xl shadow-sm p-4">
            <Skeleton className="h-4 w-24 rounded mb-4" />
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          </div>
          {/* Recent alerts list */}
          <div className="bg-white rounded-xl shadow-sm divide-y divide-gray-100">
            <div className="px-4 py-3 flex items-center justify-between">
              <Skeleton className="h-4 w-32 rounded" />
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-4">
                <Skeleton className="w-9 h-9 rounded-lg flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 rounded w-3/5" />
                  <Skeleton className="h-3 rounded w-4/5" />
                </div>
                <Skeleton className="h-5 w-14 rounded-full flex-shrink-0" />
              </div>
            ))}
          </div>
        </div>
        {/* Mobile bottom nav placeholder */}
        <div className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-white border-t border-gray-100 flex items-center justify-around px-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="w-8 h-8 rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Admin Dashboard */
function SkeletonAdminDashboard() {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      {/* Admin nav tabs */}
      <div className="bg-white border-b border-gray-100 flex gap-1 px-4 py-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20 rounded-lg" />
        ))}
      </div>
      <div className="p-4 md:p-6 space-y-4 md:space-y-6">
        <Skeleton className="h-6 w-44 rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
        {/* 4 stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-lg flex-shrink-0" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-10 rounded" />
                <Skeleton className="h-3 w-16 rounded" />
              </div>
            </div>
          ))}
        </div>
        {/* Recent incidents + side panels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white rounded-xl shadow-sm divide-y divide-gray-100">
            <div className="px-5 py-4 flex items-center justify-between">
              <Skeleton className="h-4 w-36 rounded" />
              <Skeleton className="h-4 w-14 rounded" />
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-5 py-4">
                <Skeleton className="w-8 h-8 rounded-lg flex-shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 rounded w-1/2" />
                  <Skeleton className="h-3 rounded w-3/4" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
              <Skeleton className="h-4 w-20 rounded" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex justify-between">
                  <Skeleton className="h-3.5 w-24 rounded" />
                  <Skeleton className="h-3.5 w-8 rounded" />
                </div>
              ))}
            </div>
            <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
              <Skeleton className="h-4 w-24 rounded" />
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex justify-between">
                  <Skeleton className="h-3.5 w-32 rounded" />
                  <Skeleton className="h-3.5 w-16 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Map page (admin or resident) */
function SkeletonMapPage({ isAdmin = false }) {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      {isAdmin && (
        <div className="bg-white border-b border-gray-100 flex gap-1 px-4 py-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-20 rounded-lg" />
          ))}
        </div>
      )}
      <div className="p-4 md:p-6">
        {/* Filter bar */}
        <div className="flex flex-wrap gap-2 mb-4">
          <Skeleton className="h-9 w-32 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        {/* Map area */}
        <div className="relative rounded-xl overflow-hidden bg-blue-50 animate-pulse" style={{ height: 'calc(100vh - 200px)', minHeight: 400 }}>
          <div className="absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'linear-gradient(rgba(147,197,253,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.5) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
          <div className="absolute inset-8 rounded-2xl border-2 border-blue-200/60" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <div className="w-8 h-8 rounded-full border-2 border-blue-300 border-t-blue-500 animate-spin" />
            <span className="text-xs text-blue-400 font-medium">Loading map…</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── AllReports admin page */
function SkeletonAllReports() {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      <div className="bg-white border-b border-gray-100 flex gap-1 px-4 py-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20 rounded-lg" />
        ))}
      </div>
      <div className="p-4 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-32 rounded-lg" />
          <Skeleton className="h-6 w-20 rounded-lg" />
        </div>
        {/* 4 summary cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-4 space-y-2">
              <Skeleton className="h-3 w-20 rounded" />
              <Skeleton className="h-7 w-12 rounded" />
            </div>
          ))}
        </div>
        {/* Toolbar */}
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 flex-1 min-w-[160px] rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
        {/* Incident rows */}
        <div className="bg-white rounded-xl shadow-sm divide-y divide-gray-100">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-4">
              <Skeleton className="w-8 h-8 rounded-lg flex-shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 rounded w-2/5" />
                <Skeleton className="h-3 rounded w-3/5" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full flex-shrink-0" />
              <Skeleton className="h-5 w-12 rounded flex-shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Analytics page */
function SkeletonAnalytics() {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      <div className="bg-white border-b border-gray-100 flex gap-1 px-4 py-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20 rounded-lg" />
        ))}
      </div>
      <div className="p-4 md:p-6 space-y-4 md:space-y-6">
        <div>
          <Skeleton className="h-7 w-32 rounded-lg mb-2" />
          <Skeleton className="h-3.5 w-48 rounded" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-4 text-center space-y-2">
              <Skeleton className="h-8 w-14 mx-auto rounded" />
              <Skeleton className="h-3 w-20 mx-auto rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-4">
              <Skeleton className="h-4 w-36 rounded mb-4" />
              <Skeleton className="h-48 md:h-56 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Manage Users */
function SkeletonManageUsers() {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      <div className="p-4 md:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-40 rounded" />
            <Skeleton className="h-3.5 w-64 rounded" />
          </div>
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-8 rounded" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
            </div>
          ))}
        </div>
        {/* Filter pills */}
        <div className="flex gap-2 flex-wrap">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-20 rounded-full" />
          ))}
        </div>
        {/* Search */}
        <Skeleton className="h-10 w-full rounded-xl" />
        {/* User rows */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 md:px-5 py-4">
              <Skeleton className="w-10 h-10 rounded-full flex-shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <Skeleton className="h-3.5 w-36 rounded" />
                <Skeleton className="h-3 w-48 rounded" />
              </div>
              <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-8 w-8 rounded-lg flex-shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Emergency Contacts */
function SkeletonEmergencyContacts() {
  return (
    <div className="pb-16 md:pb-0">
      <SkeletonTopBar />
      <div className="p-4 md:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-44 rounded" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        {/* Organization section cards */}
        {Array.from({ length: 3 }).map((_, section) => (
          <div key={section} className="bg-white rounded-xl shadow-sm overflow-hidden">
            <Skeleton className="h-10 w-full rounded-t-xl" />
            {Array.from({ length: section === 0 ? 1 : 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 p-4 border-b border-gray-100 last:border-0">
                <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32 rounded" />
                  <Skeleton className="h-3 w-20 rounded" />
                </div>
                <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Admin Verification Review */
function SkeletonVerificationReview() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <div className="flex-1 pb-16 md:pb-0">
        <SkeletonTopBar />
        <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-7 w-52 rounded-lg" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-4">
              <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40 rounded" />
                <Skeleton className="h-3 w-56 rounded" />
                <Skeleton className="h-3 w-32 rounded" />
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <Skeleton className="h-9 w-20 rounded-xl" />
                <Skeleton className="h-9 w-20 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Profile page */
function SkeletonProfilePage() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <SkeletonResidentSidebar />
      <div className="flex-1 pb-20 md:pb-0">
        <SkeletonTopBar showSidebar />
        <div className="p-4 md:p-6 lg:p-8 max-w-4xl mx-auto space-y-4">
          {/* Header card */}
          <Skeleton className="h-32 w-full rounded-2xl" />
          {/* Info grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-4">
                  <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-2.5 w-16 rounded" />
                    <Skeleton className="h-4 w-36 rounded" />
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-4">
                  <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-2.5 w-16 rounded" />
                    <Skeleton className="h-4 w-36 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Skeleton className="h-20 w-full rounded-2xl" />
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-2xl" />
            <Skeleton className="h-12 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Verification Center */
function SkeletonVerificationCenter() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <SkeletonResidentSidebar />
      <div className="flex-1 pb-20 md:pb-0">
        <SkeletonTopBar showSidebar />
        <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-4">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
            <Skeleton className="h-5 w-36 rounded" />
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center gap-2 py-3">
                  <Skeleton className="h-8 w-12 rounded" />
                  <Skeleton className="h-3 w-16 rounded" />
                  <Skeleton className="w-8 h-8 rounded-full" />
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm p-5 space-y-3">
            <Skeleton className="h-4 w-48 rounded" />
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-5/6 rounded" />
            <Skeleton className="h-11 w-full rounded-xl mt-2" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Report Incident */
function SkeletonReportIncident() {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <SkeletonResidentSidebar />
      <div className="flex-1 pb-20 md:pb-0">
        <SkeletonTopBar showSidebar />
        <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-4">
          <Skeleton className="h-6 w-40 rounded" />
          {/* Incident type cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          {/* Map placeholder */}
          <div className="bg-blue-50 rounded-xl animate-pulse h-48 relative">
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <div className="w-7 h-7 rounded-full border-2 border-blue-300 border-t-blue-500 animate-spin" />
              <span className="text-xs text-blue-400">Loading map…</span>
            </div>
          </div>
          {/* Description */}
          <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          {/* Media upload */}
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

/* ── Barangay Officials / Emergency Hotline */
function SkeletonOfficialsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* Blue header */}
      <div className="bg-blue-600 pt-12 pb-4 px-5">
        <div className="flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-full bg-white/20" />
          <Skeleton className="h-5 w-40 rounded bg-white/20" />
        </div>
      </div>
      {/* Tabs */}
      <div className="bg-white border-b border-gray-100 flex">
        <Skeleton className="flex-1 h-12 rounded-none" />
        <Skeleton className="flex-1 h-12 rounded-none" />
      </div>
      {/* List rows */}
      <div className="flex-1 divide-y divide-gray-100">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4">
            <Skeleton className="w-11 h-11 rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3 rounded" />
              <Skeleton className="h-3 w-1/2 rounded" />
            </div>
            <Skeleton className="w-9 h-9 rounded-full flex-shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}


/* ── Generic simple page (Profile Setup, Mobile onboarding, etc.) */
function SkeletonSimplePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="h-14 bg-white border-b border-gray-100" />
      <div className="p-4 md:p-6 max-w-lg mx-auto space-y-4 mt-4">
        <Skeleton className="h-6 w-48 rounded" />
        <Skeleton className="h-4 w-64 rounded" />
        <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20 rounded" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          ))}
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

// ─── Route → skeleton mapping ────────────────────────────────────────────────
// Returns the correct skeleton for the current URL path.
function getSkeletonForPath(pathname) {
  if (pathname === '/dashboard')              return <SkeletonResidentDashboard />
  if (pathname === '/admin')                  return <SkeletonAdminDashboard />
  if (pathname === '/admin-reports')          return <SkeletonAllReports />
  if (pathname === '/admin-analytics')        return <SkeletonAnalytics />
  if (pathname === '/admin-map')              return <SkeletonMapPage isAdmin />
  if (pathname === '/resident-map')           return <SkeletonMapPage />
  if (pathname === '/admin-users')            return <SkeletonManageUsers />
  if (pathname === '/admin-contacts')         return <SkeletonEmergencyContacts />
  if (pathname === '/admin-verification')     return <SkeletonVerificationReview />
  if (pathname === '/profile')                return <SkeletonProfilePage />
  if (pathname === '/verification')           return <SkeletonVerificationCenter />
  if (pathname === '/report')                 return <SkeletonReportIncident />
  if (pathname === '/barangay-officials')     return <SkeletonOfficialsPage />
  if (pathname === '/profile-setup')          return <SkeletonSimplePage />
  if (pathname === '/terms')                  return <SkeletonSimplePage />
  if (pathname === '/onboarding')             return <SkeletonSimplePage />
  if (['/login','/admin-login','/signup','/forgot-password','/reset-password'].includes(pathname))
    return <SkeletonAuthPage />
  // Fallback: minimal centered pulse
  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="w-10 h-10 rounded-full border-2 border-blue-200 border-t-blue-500 animate-spin" />
    </div>
  )
}

// Route-aware loading screen — reads the current path and returns the matching skeleton.
function LoadingScreen() {
  const location = useLocation()
  return getSkeletonForPath(location.pathname)
}

// ── Lazy-loaded pages — each becomes its own chunk at build time ──────────
// Resident pages
const LandingPage          = lazy(() => import('./pages/LandingPage'))
const MobileIntroPage      = lazy(() => import('./pages/MobileIntroPage'))
const MobileTermsPage      = lazy(() => import('./pages/MobileTermsPage'))
const MobileOnboardingPage = lazy(() => import('./pages/MobileOnboardingPage'))
const Login                = lazy(() => import('./pages/Login'))
const Signup               = lazy(() => import('./pages/Signup'))
const ProfileSetup         = lazy(() => import('./pages/ProfileSetup'))
const Dashboard            = lazy(() => import('./pages/Dashboard'))
const ReportIncident       = lazy(() => import('./pages/ReportIncident'))
const IncidentMap          = lazy(() => import('./pages/IncidentMap'))
const Profile              = lazy(() => import('./pages/Profile'))
const VerificationCenter   = lazy(() => import('./pages/VerificationCenter'))
const BarangayOfficialsPage = lazy(() => import('./pages/BarangayOfficialsPage'))

// Auth utility pages
const ForgotPassword          = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword           = lazy(() => import('./pages/ResetPassword'))

// Admin login page
const AdminLogin              = lazy(() => import('./pages/AdminLogin'))

// Admin pages — residents never download these chunks
const AdminDashboard          = lazy(() => import('./pages/AdminDashboard'))
const AdminMap                = lazy(() => import('./pages/AdminMap'))
const AllReports              = lazy(() => import('./pages/AllReports'))
const Analytics               = lazy(() => import('./pages/AnalyticsPage'))
const EmergencyContacts       = lazy(() => import('./pages/EmergencyContacts'))
const AdminVerificationReview = lazy(() => import('./pages/AdminVerificationReview'))
const ManageUsers             = lazy(() => import('./pages/ManageUsers'))


// Detect if running inside the Capacitor Android APK (or any native Capacitor container).
// Capacitor.isNativePlatform() returns true only when the JS bundle is running inside a
// native WebView built with Capacitor — it returns false in every real browser, including
// Chrome/Edge/Firefox on Android, and browser-installed PWAs.
// Falls back to the standalone media-query for iOS Safari PWA installs.
function isNativeApp() {
  try {
    if (Capacitor.isNativePlatform()) return true
  } catch {
    // Capacitor not available — fall through to CSS media query
  }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true // iOS Safari PWA
  )
}

// Detect mobile/tablet screen
function isMobileScreen() {
  return window.innerWidth < 1024
}

// Protected Route Component - redirects to dashboard if logged in
function ProtectedLanding() {
  const { user, profile, loading } = useAuth()
  
  if (loading) return <LoadingScreen />

  if (user && profile) {
    // On Capacitor APK (or iOS PWA): always restore the session straight to dashboard
    if (isNativeApp()) {
      return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />
    }
    // On web browser: only redirect if user is actively in the same tab session
    const activeSession = sessionStorage.getItem('activeWebSession')
    if (activeSession) {
      return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />
    }
    // Tab was freshly opened — always show the landing page (desktop or mobile browser)
    return <LandingPage />
  }
  
  // Not logged in:
  // - Capacitor APK/native on mobile → go to /welcome (onboarding flow)
  // - Browser (any screen size) → show LandingPage
  if (isNativeApp() && isMobileScreen()) {
    return <Navigate to="/welcome" replace />
  }
  return <LandingPage />
}

// Mobile welcome/intro route guard
// If user is already authenticated, skip to their dashboard
function MobileWelcomeRoute() {
  const { user, profile, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (user && profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />
  }
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MobileIntroPage />
    </Suspense>
  )
}

// Returns true if the user has an active (non-expired) suspension
function isActivelySuspended(profile) {
  if (!profile?.is_suspended) return false
  if (!profile.suspension_expires_at) return true // indefinite
  return new Date(profile.suspension_expires_at).getTime() > Date.now()
}

// Require authenticated user — redirects to /login if not logged in
// Shows SuspendedScreen if the account is currently suspended
function RequireAuth({ children }) {
  const { user, profile, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  if (isActivelySuspended(profile)) return <SuspendedScreen profile={profile} />
  return children
}

// Require admin role — redirects to /dashboard if not an admin
function RequireAdmin({ children }) {
  const { user, profile, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  if (profile?.role !== 'admin') return <Navigate to="/dashboard" replace />
  return children
}

// Auth Route Component - redirects to dashboard if already logged in
// On the Capacitor APK: always redirect (session persists across app closes).
// On web browser: only redirect if the user is actively in the same tab session,
// preventing a stale localStorage session from bouncing the user to the dashboard.
function AuthRoute({ children }) {
  const { user, profile, loading } = useAuth()
  
  if (loading) return <LoadingScreen />
  
  if (user && profile) {
    const native = (() => { try { return Capacitor.isNativePlatform() } catch { return false } })()
    const hasActiveSession = !!sessionStorage.getItem('activeWebSession')
    if (native || hasActiveSession) {
      return <Navigate to={profile.role === 'admin' ? '/admin' : '/dashboard'} replace />
    }
  }
  
  return children
}

// Stamp the session when user is on any PROTECTED route within the same tab.
// Explicitly excludes the landing page ("/") so that a freshly-opened browser tab
// that still has a Supabase session in localStorage is NOT auto-redirected to the
// dashboard — the user must actively navigate past the landing page first.
// On the Capacitor APK this stamp is irrelevant (isNativeApp() always redirects),
// but it is harmless to set it there as well.
function SessionStamp() {
  const { user } = useAuth()
  const location = useLocation()
  useEffect(() => {
    // Only stamp when the user is on a route that is past the landing page.
    // "/" itself must never trigger the stamp — that would cause an immediate
    // redirect loop on a fresh browser tab with a stale localStorage session.
    if (user && location.pathname !== '/') {
      sessionStorage.setItem('activeWebSession', '1')
    }
  }, [user, location.pathname])
  return null
}

function AppRoutes() {
  const [showSplash, setShowSplash] = useState(false)
  const { loading } = useAuth()

  useEffect(() => {
    // Splash screen ONLY shows when running as Capacitor APK / native app.
    // Never show it in a browser — browser users see the landing page directly.
    const standalone = isNativeApp()
    const hasShownSplash = sessionStorage.getItem('splashShown')

    if (standalone && !hasShownSplash) {
      setShowSplash(true)
    }
  }, [])

  const handleSplashComplete = () => {
    setShowSplash(false)
    sessionStorage.setItem('splashShown', 'true')
  }

  // Show splash screen FIRST (APK/standalone only)
  if (showSplash) {
    return <SplashScreen onComplete={handleSplashComplete} />
  }

  if (loading) {
    return <LoadingScreen />
  }

  return (
    <>
      <SessionStamp />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
        {/* Landing page - redirects to dashboard if logged in */}
        <Route path="/" element={<ProtectedLanding />} />
        
        {/* Mobile welcome/intro page (Step 2 of resident onboarding) */}
        <Route path="/welcome" element={<MobileWelcomeRoute />} />

        {/* Mobile Terms of Use page (Step 6) — requires auth, shown to new users */}
        <Route path="/terms" element={<RequireAuth><MobileTermsPage /></RequireAuth>} />

        {/* Mobile Onboarding / Key Features page (Step 7) — after terms acceptance */}
        <Route path="/onboarding" element={<RequireAuth><MobileOnboardingPage /></RequireAuth>} />
        
        {/* Auth routes — NOT wrapped in AuthRoute so login pages control their own redirect logic */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<AuthRoute><Signup /></AuthRoute>} />
        <Route path="/admin-login" element={<AdminLogin />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        
        {/* Protected routes — require authenticated user */}
        <Route path="/profile-setup" element={<RequireAuth><ProfileSetup /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/report" element={<RequireAuth><ReportIncident /></RequireAuth>} />
        <Route path="/resident-map" element={<RequireAuth><IncidentMap /></RequireAuth>} />
        <Route path="/verification" element={<RequireAuth><VerificationCenter /></RequireAuth>} />
        <Route path="/barangay-officials" element={<RequireAuth><BarangayOfficialsPage /></RequireAuth>} />

        {/* Admin routes — require admin role */}
        <Route path="/admin" element={<RequireAdmin><AdminLayout><AdminDashboard /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-map" element={<RequireAdmin><AdminLayout><AdminMap /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-reports" element={<RequireAdmin><AdminLayout><AllReports /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-analytics" element={<RequireAdmin><AdminLayout><Analytics /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-contacts" element={<RequireAdmin><AdminLayout><EmergencyContacts /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-verification" element={<RequireAdmin><AdminLayout><AdminVerificationReview /></AdminLayout></RequireAdmin>} />
        <Route path="/admin-settings" element={<Navigate to="/admin" replace />} />
        <Route path="/admin-users" element={<RequireAdmin><AdminLayout><ManageUsers /></AdminLayout></RequireAdmin>} />
      </Routes>
      </Suspense>
    </>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <SidebarProvider>
                <AppRoutes />
                <OfflineIndicator />
                <UpdateBanner />
              </SidebarProvider>
            </ErrorBoundary>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
