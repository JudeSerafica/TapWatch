import { useAuth } from '../context/useAuth'
import NotificationButton from './NotificationButton'

/**
 * ResidentMobileHeader
 * Blue header shown on mobile + tablet (< lg breakpoint) for all resident pages.
 * Design: blue bg · "Hello, <name>! 👋" + subtitle left · bell icon right.
 *
 * Props:
 *   subtitle            – line under the greeting
 *   onNotificationClick – forwarded to NotificationButton
 */
export default function ResidentMobileHeader({
  subtitle = 'Stay safe, stay informed.',
  onNotificationClick,
}) {
  const { profile, user } = useAuth()

  const firstName = (
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Resident'
  ).split(' ')[0]

  return (
    <header className="lg:hidden sticky top-0 z-40 bg-blue-600 px-5 pt-10 pb-4">
      <div className="flex items-start justify-between gap-3">

        {/* Left — greeting */}
        <div>
          <h1 className="text-white text-xl font-bold leading-snug">
            Hello, {firstName}!{' '}
            <span role="img" aria-label="wave">👋</span>
          </h1>
          <p className="text-blue-200 text-sm mt-0.5 leading-snug">{subtitle}</p>
        </div>

        {/* Right — notification bell (wrapped to invert colours on blue bg) */}
        <div className="mt-0.5 flex-shrink-0 [&_button]:bg-transparent [&_button]:border-transparent [&_button]:text-white [&_button:hover]:bg-blue-500 [&_button:hover]:border-transparent [&_svg]:text-white">
          <NotificationButton onNotificationClick={onNotificationClick} />
        </div>

      </div>
    </header>
  )
}
