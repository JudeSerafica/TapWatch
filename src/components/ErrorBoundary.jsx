import { Component } from 'react'

// Auto-reload at most once per window. Reloading on EVERY error caused an
// endless "Loading, please wait…" loop whenever the error was persistent.
const RELOAD_KEY = 'tw:errorBoundaryReloadAt'
const RELOAD_WINDOW_MS = 30 * 1000

function recentlyReloaded() {
  try {
    const at = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
    return Date.now() - at < RELOAD_WINDOW_MS
  } catch {
    return true // storage unavailable — never auto-reload rather than risk a loop
  }
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null, willReload: false }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)

    if (recentlyReloaded()) {
      // Already retried once — stop and show the error instead of looping
      this.setState({ errorInfo, willReload: false })
      return
    }

    this.setState({ errorInfo, willReload: true })
    try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())) } catch { /* ignore */ }
    setTimeout(() => {
      window.location.reload()
    }, 1000)
  }

  handleManualReload = () => {
    try { sessionStorage.removeItem(RELOAD_KEY) } catch { /* ignore */ }
    window.location.reload()
  }

  render() {
    if (this.state.hasError && !this.state.willReload) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 px-4">
          <div className="flex flex-col items-center gap-4 max-w-md text-center">
            <img
              src="/Tapinac.logo.jpg"
              alt="Tap-Watch"
              className="w-14 h-14 rounded-full object-cover shadow"
            />
            <div>
              <p className="text-base font-bold text-gray-800">Something went wrong</p>
              <p className="text-sm text-gray-500 mt-1">This page failed to load. Please try again.</p>
            </div>
            {this.state.error?.message && (
              <p className="text-xs text-gray-400 break-all bg-white/70 border border-gray-200 rounded-lg px-3 py-2">
                {this.state.error.message}
              </p>
            )}
            <button
              onClick={this.handleManualReload}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
            >
              Reload
            </button>
          </div>
        </div>
      )
    }

    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100">
          <div className="flex flex-col items-center gap-5">

            {/* Logo + spinning ring */}
            <div className="relative">
              {/* Outer spinning ring */}
              <div className="w-20 h-20 rounded-full border-4 border-blue-100 border-t-blue-500 animate-spin" />
              {/* Logo centered inside */}
              <div className="absolute inset-0 flex items-center justify-center">
                <img
                  src="/Tapinac.logo.jpg"
                  alt="Tap-Watch"
                  className="w-11 h-11 rounded-full object-cover shadow"
                />
              </div>
            </div>

            {/* Text */}
            <div className="text-center">
              <p className="text-base font-bold text-gray-800 tracking-wide">
                Tap<span className="text-blue-600">-Watch</span>
              </p>
              <p className="text-sm text-gray-400 mt-1">Loading, please wait…</p>
            </div>

            {/* Subtle dot pulse */}
            <div className="flex items-center gap-1.5">
              {[0, 150, 300].map(delay => (
                <span
                  key={delay}
                  className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-bounce"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
