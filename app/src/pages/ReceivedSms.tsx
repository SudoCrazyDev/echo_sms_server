import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { http } from '@/lib/http'

type ReceivedSms = {
  id: number
  from: string
  to: string
  message: string
  receivedAt: string
}

export default function ReceivedSms() {
  const [messages, setMessages] = useState<ReceivedSms[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')

  const loadMessages = async () => {
    setState('loading')
    try {
      const response = await http.get<ReceivedSms[]>('/sms/received')
      const data = Array.isArray(response.data) ? response.data : []
      setMessages(data)
      setState('idle')
    } catch {
      setState('error')
    }
  }

  useEffect(() => {
    void loadMessages()
  }, [])

  return (
    <div className='space-y-8'>
      <section className='rounded-3xl border border-border bg-card p-8 shadow-sm'>
        <div className='flex items-center justify-between gap-4'>
          <div>
            <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
              Inbox
            </p>
            <h1 className='mt-3 text-3xl font-semibold text-foreground'>Received SMS</h1>
            <p className='mt-2 max-w-xl text-sm text-muted-foreground'>
              Review inbound messages and audit delivery activity.
            </p>
          </div>
          <Button variant='outline' onClick={loadMessages} disabled={state === 'loading'}>
            {state === 'loading' ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </section>

      <section className='rounded-3xl border border-border bg-card p-6 shadow-sm'>
        <div className='flex items-center justify-between'>
          <h2 className='text-lg font-semibold text-foreground'>Messages</h2>
          <span className='rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-muted-foreground'>
            {messages.length} total
          </span>
        </div>
        <div className='mt-4'>
          {state === 'error' ? (
            <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
              Unable to load messages.
            </div>
          ) : messages.length === 0 ? (
            <div className='rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
              No incoming messages yet.
            </div>
          ) : (
            <div className='grid gap-4'>
              {messages.map((sms) => (
                <div key={sms.id} className='rounded-2xl border border-border bg-background/60 p-4'>
                  <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
                    <span>From: {sms.from}</span>
                    <span>To: {sms.to}</span>
                    <span>{sms.receivedAt}</span>
                  </div>
                  <p className='mt-3 text-sm text-foreground'>{sms.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
