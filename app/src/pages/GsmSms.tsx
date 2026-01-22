import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiBaseUrl, http } from '@/lib/http'

type SavedModem = {
  id: number
  friendlyName: string
  comPort: string
}

type ReceivedSms = {
  id: number
  from: string
  to: string
  message: string
  receivedAt: string
}

type SentSms = {
  id: number
  to: string
  message: string
  sentAt: string
}

export default function GsmSms() {
  const { modemId } = useParams()
  const [modem, setModem] = useState<SavedModem | null>(null)
  const [modemsState, setModemsState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [messages, setMessages] = useState<ReceivedSms[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [tab, setTab] = useState<'received' | 'sent'>('received')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [sentMessages, setSentMessages] = useState<SentSms[]>([])
  const [sentState, setSentState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [sentPage, setSentPage] = useState(1)
  const [sentPageCount, setSentPageCount] = useState(1)
  const [composeOpen, setComposeOpen] = useState(false)
  const [composeTo, setComposeTo] = useState('')
  const [composeMessage, setComposeMessage] = useState('')
  const [composeState, setComposeState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [composeError, setComposeError] = useState('')

  const resolvedModemId = useMemo(() => Number(modemId), [modemId])
  const uid = useMemo(() => {
    const cryptoObj = globalThis.crypto
    if (cryptoObj?.randomUUID) {
      return cryptoObj.randomUUID()
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`
  }, [])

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

  const loadReceived = async () => {
    if (!Number.isFinite(resolvedModemId)) return
    setState('loading')
    try {
      const response = await http.get<{ data: ReceivedSms[]; meta: { total: number; perPage: number; lastPage: number; currentPage: number } }>('/sms/received', {
        params: { modemId: resolvedModemId, page },
      })
      const payload = response.data
      const data = Array.isArray(payload?.data) ? payload.data : []
      setMessages(data)
      setPageCount(payload?.meta?.lastPage ?? 1)
      setState('idle')
    } catch {
      setState('error')
    }
  }

  const loadSent = async () => {
    if (!Number.isFinite(resolvedModemId)) return
    setSentState('loading')
    try {
      const response = await http.get<{
        data: SentSms[]
        meta: { total: number; perPage: number; lastPage: number; currentPage: number }
      }>('/sms/sent', {
        params: { modemId: resolvedModemId, page: sentPage },
      })
      const payload = response.data
      const data = Array.isArray(payload?.data) ? payload.data : []
      setSentMessages(data)
      setSentPageCount(payload?.meta?.lastPage ?? 1)
      setSentState('idle')
    } catch {
      setSentState('error')
    }
  }

  useEffect(() => {
    void loadModem()
  }, [modemId])

  useEffect(() => {
    if (tab !== 'received') return
    void loadReceived()
  }, [tab, resolvedModemId, page])

  useEffect(() => {
    if (tab !== 'sent') return
    void loadSent()
  }, [tab, resolvedModemId, sentPage])

  useEffect(() => {
    if (tab !== 'received' || !modem?.id) return
    const channel = `modems/${modem.id}/sms`
    const url = new URL('/__transmit/events', apiBaseUrl)
    url.searchParams.set('uid', uid)

    const source = new EventSource(url.toString())

    const subscribe = async () => {
      await http.post('/__transmit/subscribe', { uid, channel })
    }

    const unsubscribe = async () => {
      await http.post('/__transmit/unsubscribe', { uid, channel })
    }

    const onMessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as { channel: string; payload: ReceivedSms }
        if (data.channel !== channel) return
        const payload = data.payload
        if (!payload?.id) return
        setMessages((current) => {
          if (current.some((item) => item.id === payload.id)) return current
          return [payload, ...current]
        })
      } catch {
        // ignore malformed events
      }
    }

    source.addEventListener('open', () => {
      void subscribe()
    })
    source.addEventListener('message', onMessage)

    return () => {
      void unsubscribe()
      source.removeEventListener('message', onMessage)
      source.close()
    }
  }, [tab, modem?.id, uid])

  useEffect(() => {
    setPage(1)
    setSentPage(1)
  }, [tab, modem?.id])

  const handleComposeSend = async () => {
    if (!Number.isFinite(resolvedModemId) || !composeTo || !composeMessage) return
    setComposeState('loading')
    setComposeError('')
    try {
      await http.post('/sms/sent', {
        modemId: resolvedModemId,
        to: composeTo,
        message: composeMessage,
      })
      setComposeState('idle')
      setComposeOpen(false)
      setComposeTo('')
      setComposeMessage('')
      setSentPage(1)
      if (tab === 'sent') {
        await loadSent()
      }
    } catch {
      setComposeState('error')
      setComposeError('Failed to send SMS. Please try again.')
    }
  }

  const formatTimestamp = (value: string) => {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) {
      return { date: value, time: '' }
    }
    return {
      date: parsed.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
      time: parsed.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }),
    }
  }

  return (
    <div className='space-y-8'>
      <section className='rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
              GSM / Messages
            </p>
            <h1 className='mt-3 text-3xl font-semibold text-foreground'>Modem SMS</h1>
            <p className='mt-2 text-sm text-muted-foreground'>
              {modem
                ? `Viewing messages for ${modem.friendlyName} (${modem.comPort}).`
                : 'Loading modem details...'}
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Button variant='outline' asChild>
              <Link to='/gsm'>Back to GSM</Link>
            </Button>
            {tab === 'sent' ? (
              <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
              <DialogTrigger asChild>
                  <Button>Compose message</Button>
                </DialogTrigger>
              <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Compose message</DialogTitle>
                    <DialogDescription>Send a new SMS from this modem.</DialogDescription>
                  </DialogHeader>
                  <div className='grid gap-4'>
                    <div className='grid gap-2'>
                      <Label htmlFor='smsTo'>To</Label>
                      <Input
                        id='smsTo'
                        value={composeTo}
                        onChange={(event) => setComposeTo(event.target.value)}
                        placeholder='+63 900 000 0000'
                      />
                    </div>
                    <div className='grid gap-2'>
                      <Label htmlFor='smsMessage'>Message</Label>
                      <textarea
                        id='smsMessage'
                        value={composeMessage}
                        onChange={(event) => setComposeMessage(event.target.value)}
                        placeholder='Write your message...'
                        rows={4}
                        className='w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-[0_3px_0_0_rgba(0,0,0,0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30'
                      />
                    </div>
                    {composeState === 'error' ? (
                      <p className='text-xs text-destructive'>{composeError}</p>
                    ) : null}
                  </div>
                  <DialogFooter>
                    <Button
                      variant='outline'
                      onClick={() => setComposeOpen(false)}
                      type='button'
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleComposeSend}
                      disabled={composeState === 'loading'}
                      type='button'
                    >
                      {composeState === 'loading' ? 'Sending...' : 'Send'}
                    </Button>
                    {composeState === 'error' ? (
                      <Button
                        variant='outline'
                        onClick={handleComposeSend}
                        type='button'
                      >
                        Retry
                      </Button>
                    ) : null}
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            ) : null}
            <Button
              variant='outline'
              size='icon'
              onClick={() => (tab === 'received' ? loadReceived() : loadSent())}
              disabled={
                tab === 'received'
                  ? state === 'loading' || !Number.isFinite(resolvedModemId)
                  : sentState === 'loading' || !Number.isFinite(resolvedModemId)
              }
              aria-label='Refresh messages'
              title='Refresh'
            >
              <RefreshCw
                className={
                  tab === 'received'
                    ? state === 'loading'
                      ? 'h-4 w-4 animate-spin'
                      : 'h-4 w-4'
                    : sentState === 'loading'
                      ? 'h-4 w-4 animate-spin'
                      : 'h-4 w-4'
                }
              />
            </Button>
          </div>
        </div>
      </section>

      <section className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div className='flex items-center gap-2 rounded-full border border-border bg-muted/60 p-1 text-sm'>
            <button
              type='button'
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === 'received'
                  ? 'bg-white shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setTab('received')}
            >
              Received
            </button>
            <button
              type='button'
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === 'sent'
                  ? 'bg-white shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={() => setTab('sent')}
            >
              Sent
            </button>
          </div>
          {modemsState === 'error' ? (
            <span className='text-xs text-destructive'>Unable to load modem details.</span>
          ) : null}
        </div>

        <div className='mt-4'>
          {tab === 'sent' ? (
            sentState === 'error' ? (
              <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
                Unable to load sent messages.
              </div>
            ) : sentMessages.length === 0 ? (
              <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
                No sent messages yet for this modem.
              </div>
            ) : (
              <div className='space-y-4'>
                <div className='grid gap-3'>
                  {sentMessages.map((sms, index) => {
                    const { date, time } = formatTimestamp(sms.sentAt)
                    return (
                      <div
                        key={sms.id}
                        className='rounded-2xl border border-border bg-background/80 p-3 shadow-[0_6px_14px_rgba(15,23,42,0.04)] animate-in fade-in-0 slide-in-from-top-1 duration-500'
                        style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
                      >
                        <div className='flex items-start justify-between gap-4 text-[11px] text-muted-foreground'>
                          <span>To: {sms.to}</span>
                          <div className='text-right'>
                            <div className='text-[10px] uppercase tracking-[0.16em]'>{date}</div>
                            {time ? <div className='text-[11px]'>{time}</div> : null}
                          </div>
                        </div>
                        <p className='mt-2 text-sm text-foreground'>{sms.message}</p>
                      </div>
                    )
                  })}
                </div>
                <div className='flex items-center justify-between text-xs text-muted-foreground'>
                  <span>
                    Page {sentPage} of {sentPageCount}
                  </span>
                  <div className='flex items-center gap-2'>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => setSentPage((current) => Math.max(1, current - 1))}
                      disabled={sentPage === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => setSentPage((current) => Math.min(sentPageCount, current + 1))}
                      disabled={sentPage >= sentPageCount}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </div>
            )
          ) : modemsState === 'error' ? (
            <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
              Unable to load modem details.
            </div>
          ) : !modem ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
              Select a modem to view its messages.
            </div>
          ) : state === 'error' ? (
            <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
              Unable to load messages for this modem.
            </div>
          ) : messages.length === 0 ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
              No incoming messages yet for this modem.
            </div>
          ) : (
            <div className='space-y-4'>
              <div className='grid gap-3'>
                {messages.map((sms, index) => {
                const { date, time } = formatTimestamp(sms.receivedAt)
                return (
                <div
                  key={sms.id}
                  className='rounded-2xl border border-border bg-background/80 p-3 shadow-[0_6px_14px_rgba(15,23,42,0.04)] animate-in fade-in-0 slide-in-from-top-1 duration-500'
                  style={{ animationDelay: `${Math.min(index * 70, 350)}ms` }}
                >
                  <div className='flex items-start justify-between gap-4 text-[11px] text-muted-foreground'>
                    <span>From: {sms.from}</span>
                    <div className='text-right'>
                      <div className='text-[10px] uppercase tracking-[0.16em]'>{date}</div>
                      {time ? <div className='text-[11px]'>{time}</div> : null}
                    </div>
                  </div>
                  <p className='mt-2 text-sm text-foreground'>{sms.message}</p>
                </div>
                )
              })}
              </div>
              <div className='flex items-center justify-between text-xs text-muted-foreground'>
                <span>
                  Page {page} of {pageCount}
                </span>
                <div className='flex items-center gap-2'>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={() =>
                      setPage((current) =>
                        Math.min(pageCount, current + 1)
                      )
                    }
                    disabled={page >= pageCount}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
