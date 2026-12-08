import { useState, useEffect } from 'react'
import { IoMdNotificationsOutline } from 'react-icons/io'
import { useAuth } from '../context/useAuth'
import { supabase, uniqueChannelName } from '../lib/supabase'
import { onAppResume } from '../lib/appResume'
import NotificationCenter from './NotificationCenter'

export default function NotificationButton({ onNotificationClick }) {
  const { profile } = useAuth()
  const [unreadCount, setUnreadCount] = useState(0)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (!profile?.id) return

    // Fetch initial unread notifications count
    const fetchUnreadCount = async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false)

      if (!error && count !== null) {
        setUnreadCount(count)
      }
    }

    fetchUnreadCount()

    // Use a unique channel name per mount to avoid Supabase rejecting
    // duplicate channel registrations when the component re-mounts
    // (e.g. navigating between pages while the subscription is still alive).
    const channelName = uniqueChannelName(`notifications-${profile.id}`)
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`
        },
        () => {
          // Refetch count on any change
          fetchUnreadCount()
        }
      )
      .subscribe()

    // Also listen for manual updates from NotificationCenter
    const handleUnreadUpdate = (event) => {
      if (event.detail?.count !== undefined) {
        setUnreadCount(event.detail.count)
      } else {
        fetchUnreadCount()
      }
    }

    window.addEventListener('notificationUnreadUpdate', handleUnreadUpdate)

    // Catch up on notifications that arrived while the app was in the background
    const stopResume = onAppResume(fetchUnreadCount)

    return () => {
      supabase.removeChannel(channel)
      window.removeEventListener('notificationUnreadUpdate', handleUnreadUpdate)
      stopResume()
    }
  }, [profile?.id])

  const handleClick = () => {
    setIsOpen(!isOpen)
    if (onNotificationClick) {
      onNotificationClick()
    }
  }

  return (
    <>
      <button
        onClick={handleClick}
        className={`relative flex items-center justify-center w-9 h-9 rounded-full font-bold transition-all shadow-sm ${
          isOpen
            ? 'bg-blue-600 text-white'
            : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
        }`}
        title="Notifications"
      >
        <IoMdNotificationsOutline size={20} />
        
        {/* Badge counter */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-bold rounded-full shadow-md">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Panel */}
      <NotificationCenter 
        isOpen={isOpen} 
        onClose={() => setIsOpen(false)}
        onUpdateUnreadCount={setUnreadCount}
      />
    </>
  )
}
