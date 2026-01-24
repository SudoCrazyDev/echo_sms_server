import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { LayoutGrid, Radio, Settings as SettingsIcon, FileText } from 'lucide-react'
import LoadingScreen from './components/LoadingScreen'
import { http } from './lib/http'
import Home from './pages/Home'
import Gsm from './pages/Gsm'
import GsmEvents from './pages/GsmEvents'
import GsmSms from './pages/GsmSms'
import GsmSqlConnector from './pages/GsmSqlConnector'
import Settings from './pages/Settings'
import Logs from './pages/Logs'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${
    isActive
      ? 'bg-muted/80 text-foreground shadow-[0_4px_12px_rgba(15,23,42,0.06)]'
      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
  }`

const RETRY_INTERVAL_MS = 3000

function App() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [statusMessage, setStatusMessage] = useState('')
  const [showWelcome, setShowWelcome] = useState(true)
  const [isExiting, setIsExiting] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  const checkHealth = async (isRetry = false) => {
    setStatus('loading')
    setStatusMessage('')

    if (isRetry) {
      setRetryCount((prev) => prev + 1)
    }

    try {
      await http.get('/health')
      setStatus('ready')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach the API.'
      setStatus('error')
      setStatusMessage(message)
    }
  }

  useEffect(() => {
    checkHealth()
  }, [])

  // Auto-retry when status is error
  useEffect(() => {
    if (status !== 'error') return

    const timeout = setTimeout(() => {
      checkHealth(true)
    }, RETRY_INTERVAL_MS)

    return () => clearTimeout(timeout)
  }, [status, retryCount])

  useEffect(() => {
    if (status !== 'ready' || !showWelcome) return
    setIsExiting(true)
    const timeout = setTimeout(() => {
      setShowWelcome(false)
      setIsExiting(false)
    }, 500)
    return () => clearTimeout(timeout)
  }, [status, showWelcome])

  return (
    <HashRouter>
      <div className='min-h-screen bg-slate-50 text-foreground'>
        <div className='flex min-h-screen'>
          <aside className='hidden w-64 flex-col border-r border-border bg-white px-4 py-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)] md:flex'>
            <div className='flex items-center gap-3 px-2'>
              <div className='flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary'>
                <LayoutGrid className='h-5 w-5' />
              </div>
              <div>
                <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
                  Dashboard
                </p>
                <h1 className='text-lg font-semibold text-foreground'>Echo SMS Server</h1>
              </div>
            </div>

            <nav className='mt-8 flex flex-col gap-2'>
              <NavLink to='/' className={navLinkClass} end>
                <LayoutGrid className='h-4 w-4 text-primary' />
                Dashboard
              </NavLink>
              <NavLink to='/gsm' className={navLinkClass}>
                <Radio className='h-4 w-4 text-emerald-600' />
                GSM
              </NavLink>
              <NavLink to='/logs' className={navLinkClass}>
                <FileText className='h-4 w-4 text-amber-600' />
                Logs
              </NavLink>
              <NavLink to='/settings' className={navLinkClass}>
                <SettingsIcon className='h-4 w-4 text-slate-600' />
                Settings
              </NavLink>
            </nav>

            <div className='mt-auto rounded-2xl border border-border bg-muted/40 p-4 text-xs text-muted-foreground'>
              <p className='font-semibold text-foreground'>System status</p>
              <p className='mt-2'>API connected</p>
              <div className='mt-3 h-2 w-full overflow-hidden rounded-full bg-muted'>
                <div className='h-full w-3/4 rounded-full bg-emerald-500' />
              </div>
            </div>
          </aside>

          <div className='flex min-h-screen flex-1 flex-col'>
            <header className='border-b border-border bg-white px-6 py-4 shadow-[0_6px_16px_rgba(15,23,42,0.04)]'>
              <div className='flex items-center justify-between'>
                <div>
                  <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
                    Echo SMS Server
                  </p>
                  <h2 className='text-xl font-semibold text-foreground'>Operations Dashboard</h2>
                </div>
                <div className='hidden items-center gap-3 md:flex'>
                  <div className='rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-muted-foreground'>
                    Live
                  </div>
                  <div className='h-9 w-9 rounded-full bg-primary/10' />
                </div>
              </div>
            </header>
            <main className='flex-1 px-6 py-8'>
              <Routes>
                <Route path='/' element={<Home />} />
                <Route path='/gsm' element={<Gsm />} />
                <Route path='/gsm/:modemId/sms' element={<GsmSms />} />
                <Route path='/gsm/:modemId/events' element={<GsmEvents />} />
                <Route path='/gsm/:modemId/sql' element={<GsmSqlConnector />} />
                <Route path='/logs' element={<Logs />} />
                <Route path='/settings' element={<Settings />} />
              </Routes>
            </main>
          </div>
        </div>
        {showWelcome ? (
          <LoadingScreen
            status={status === 'ready' ? 'loading' : status}
            message={statusMessage}
            onRetry={() => checkHealth(true)}
            isExiting={isExiting}
            retryCount={retryCount}
          />
        ) : null}
      </div>
    </HashRouter>
  )
}

export default App