import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { http } from '@/lib/http'

type ApiStatus = 'idle' | 'loading' | 'ok' | 'error'

const statusCopy: Record<ApiStatus, string> = {
  idle: 'Waiting for a health check.',
  loading: 'Checking API health...',
  ok: 'API online.',
  error: 'API unreachable.',
}

export default function Home() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('idle')
  const [message, setMessage] = useState('')

  const statusStyle = useMemo(() => {
    if (apiStatus === 'ok') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
    if (apiStatus === 'error') return 'border-destructive/40 bg-destructive/10 text-destructive'
    return 'border-border bg-muted/40 text-muted-foreground'
  }, [apiStatus])

  const handleCheckApi = async () => {
    setApiStatus('loading')
    setMessage('')

    try {
      const response = await http.get('/health')
      setApiStatus('ok')
      setMessage(response.data?.message ?? 'API is healthy.')
    } catch (error) {
      setApiStatus('error')
      setMessage('Unable to reach the API.')
    }
  }

  return (
    <div className='space-y-8'>
      <section className='rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]'>
        <div className='space-y-4'>
          <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
            Echo SMS Server
          </p>
          <h1 className='text-3xl font-semibold text-foreground'>Delivery control, simplified.</h1>
          <p className='max-w-xl text-sm text-muted-foreground'>
            Monitor your API, manage users, and keep delivery stable from one focused dashboard.
          </p>
          <div className='flex flex-wrap gap-3'>
            <Button onClick={handleCheckApi} disabled={apiStatus === 'loading'}>
              {apiStatus === 'loading' ? 'Checking API...' : 'Run health check'}
            </Button>
            <Button variant='outline' asChild>
              <Link to='/settings'>Open settings</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className='grid gap-6 lg:grid-cols-[1.2fr_0.8fr]'>
        <div className='space-y-6'>
          <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
            <div className='flex items-center justify-between'>
              <div>
                <h2 className='text-lg font-semibold text-foreground'>API status</h2>
                <p className='text-sm text-muted-foreground'>
                  Check connectivity to the AdonisJS server.
                </p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusStyle}`}>
                {apiStatus === 'loading' ? 'Checking' : apiStatus.toUpperCase()}
              </span>
            </div>
            <div className='mt-4 flex items-center justify-between gap-3'>
              <p className='text-sm text-muted-foreground'>{message || statusCopy[apiStatus]}</p>
              <Button size='sm' variant='outline' onClick={handleCheckApi} disabled={apiStatus === 'loading'}>
                Retry
              </Button>
            </div>
          </div>

          <div className='grid gap-4 sm:grid-cols-3'>
            {[
              { label: 'Active connections', value: '12' },
              { label: 'Queued messages', value: '248' },
              { label: 'Success rate', value: '99.4%' },
            ].map((stat) => (
              <div
                key={stat.label}
                className='rounded-2xl border border-border bg-card p-5 shadow-[0_8px_20px_rgba(15,23,42,0.05)]'
              >
                <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
                  {stat.label}
                </p>
                <p className='mt-3 text-2xl font-semibold text-foreground'>{stat.value}</p>
                <div className='mt-2 h-2 w-full overflow-hidden rounded-full bg-muted'>
                  <div className='h-full w-2/3 rounded-full bg-primary/60' />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className='space-y-6'>
          <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
            <h3 className='text-lg font-semibold text-foreground'>Quick actions</h3>
            <p className='text-sm text-muted-foreground'>
              Launch common tasks to keep messages flowing.
            </p>
            <div className='mt-4 flex flex-col gap-3'>
              <Button variant='outline'>Create new user</Button>
              <Button variant='outline'>View delivery logs</Button>
              <Button variant='outline'>Open API console</Button>
            </div>
          </div>

          <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
            <h3 className='text-lg font-semibold text-foreground'>Recent activity</h3>
            <p className='text-sm text-muted-foreground'>Latest service events.</p>
            <ul className='mt-4 space-y-3 text-sm text-muted-foreground'>
              <li className='flex items-center justify-between'>
                <span>Health check completed</span>
                <span className='text-xs'>Just now</span>
              </li>
              <li className='flex items-center justify-between'>
                <span>API server restarted</span>
                <span className='text-xs'>5 min ago</span>
              </li>
              <li className='flex items-center justify-between'>
                <span>New user created</span>
                <span className='text-xs'>20 min ago</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
