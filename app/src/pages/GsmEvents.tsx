import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { http } from '@/lib/http'

type SavedModem = {
  id: number
  friendlyName: string
  comPort: string
}

type ModemEvent = {
  id: number
  modemName: string
  comPort: string
  type: string
  message: string
  createdAt: string
}

export default function GsmEvents() {
  const { modemId } = useParams()
  const [modem, setModem] = useState<SavedModem | null>(null)
  const [modemsState, setModemsState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [events, setEvents] = useState<ModemEvent[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')

  const resolvedModemId = useMemo(() => Number(modemId), [modemId])

  const loadModem = async () => {
    if (!Number.isFinite(resolvedModemId)) return
    setModemsState('loading')
    try {
      const response = await http.get<SavedModem[]>('/modems')
      const data = Array.isArray(response.data) ? response.data : []
      const match = data.find((item) => item.id === resolvedModemId) ?? null
      setModem(match)
      setModemsState('idle')
    } catch {
      setModemsState('error')
    }
  }

  const loadEvents = async (port?: string) => {
    if (!port) return
    setState('loading')
    try {
      const response = await http.get<ModemEvent[]>('/modems/events', {
        params: { port, limit: 50 },
      })
      const data = Array.isArray(response.data) ? response.data : []
      setEvents(data)
      setState('idle')
    } catch {
      setState('error')
    }
  }

  useEffect(() => {
    void loadModem()
  }, [modemId])

  useEffect(() => {
    void loadEvents(modem?.comPort)
  }, [modem?.comPort])

  const eventBadgeStyle = (type: string) => {
    if (type.includes('error')) return 'border-destructive/40 bg-destructive/10 text-destructive'
    if (type.includes('sms')) return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
    return 'border-border bg-muted/40 text-muted-foreground'
  }

  return (
    <div className='space-y-8'>
      <section className='rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
              GSM / Events
            </p>
            <h1 className='mt-3 text-3xl font-semibold text-foreground'>Modem Events</h1>
            <p className='mt-2 text-sm text-muted-foreground'>
              {modem
                ? `Showing events for ${modem.friendlyName} (${modem.comPort}).`
                : 'Loading modem details...'}
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Button variant='outline' asChild>
              <Link to='/gsm'>Back to GSM</Link>
            </Button>
            <Button
              variant='outline'
              size='icon'
              onClick={() => loadEvents(modem?.comPort)}
              disabled={state === 'loading' || !modem}
              aria-label='Refresh modem events'
              title='Refresh'
            >
              <RefreshCw className={state === 'loading' ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>
          </div>
        </div>
      </section>

      <section className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <h2 className='text-lg font-semibold text-foreground'>Events</h2>
          {modemsState === 'error' ? (
            <span className='text-xs text-destructive'>Unable to load modem details.</span>
          ) : null}
        </div>

        <div className='mt-4'>
          {modemsState === 'error' ? (
            <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
              Unable to load modem details.
            </div>
          ) : !modem ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
              Select a modem to view its events.
            </div>
          ) : state === 'error' ? (
            <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
              Unable to load modem events.
            </div>
          ) : events.length === 0 ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
              No events recorded for this modem yet.
            </div>
          ) : (
            <div className='grid gap-3'>
              {events.map((event) => (
                <div
                  key={event.id}
                  className='rounded-xl border border-border bg-background/80 p-4 shadow-[0_6px_14px_rgba(15,23,42,0.04)]'
                >
                  <div className='flex items-center justify-between gap-2 text-xs text-muted-foreground'>
                    <span>{event.modemName}</span>
                    <span>{event.createdAt}</span>
                  </div>
                  <div className='mt-2 flex items-center justify-between gap-2'>
                    <div className='text-sm text-foreground'>{event.message}</div>
                    <span
                      className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase ${eventBadgeStyle(
                        event.type
                      )}`}
                    >
                      {event.type.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <div className='mt-1 text-xs text-muted-foreground'>Port: {event.comPort}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
