import React from 'react'
import { t } from '@flashlearn/shared-utils'
import { useAppStore } from '../store'

interface State {
  hasError: boolean
  error: Error | null
}

function getLang(): 'vi'|'en' {
  try {
    const s = (useAppStore as any).getState?.()
    return (s?.language === 'en' ? 'en' : 'vi') as 'vi'|'en'
  } catch {
    return 'vi'
  }
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      const lang = getLang()
      return (
        <div className="min-h-screen flex items-center justify-center p-8 bg-gray-900 text-white">
          <div className="text-center max-w-md">
            <h1 className="text-2xl font-bold mb-2">{t(lang, 'error.somethingWrong')}</h1>
            <p className="text-gray-400 text-sm mb-6">
              {this.state.error?.message ?? t(lang, 'error.unexpected')}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-5 py-2.5 bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              {t(lang, 'error.tryAgain')}
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
