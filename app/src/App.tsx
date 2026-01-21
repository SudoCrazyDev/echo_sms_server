import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { Inbox, LayoutGrid, Radio, Settings as SettingsIcon } from 'lucide-react'
import LoadingScreen from './components/LoadingScreen'
import { http } from './lib/http'
import Home from './pages/Home'
import Gsm from './pages/Gsm'
import Settings from './pages/Settings'
import ReceivedSms from './pages/ReceivedSms'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${
    isActive
      ? 'bg-gradient-to-r from-primary/15 via-primary/10 to-transparent text-foreground'
      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
  }`

function App() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [statusMessage, setStatusMessage] = useState('')

  const checkHealth = async () => {
    setStatus('loading')
    setStatusMessage('')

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

  if (status !== 'ready') {
    return <LoadingScreen status={status} message={statusMessage} onRetry={checkHealth} />
  }

  return (
    <HashRouter>
      <div className='min-h-screen bg-background text-foreground'>
        <div className='flex min-h-screen'>
          <aside className='hidden w-64 flex-col border-r border-border bg-white/80 px-4 py-6 backdrop-blur md:flex'>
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
              <NavLink to='/sms' className={navLinkClass}>
                <Inbox className='h-4 w-4 text-violet-600' />
                Received SMS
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
            <header className='border-b border-border bg-white/70 px-6 py-4 backdrop-blur'>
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
                <Route path='/sms' element={<ReceivedSms />} />
                <Route path='/settings' element={<Settings />} />
              </Routes>
            </main>
          </div>
        </div>
      </div>
    </HashRouter>
  )
}

export default App