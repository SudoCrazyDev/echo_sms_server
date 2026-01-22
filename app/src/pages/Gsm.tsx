import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Play, Trash2, Database } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { http } from '@/lib/http'

type PortOption = {
  port: string
  name: string
  ok?: boolean
  baudRate?: number | null
  error?: string | null
}

type ModemStatus = {
  signalQuality: string
  simStatus: string
  simNumber?: string
  networkSupplier: string
  networkStatus: string
}

type SavedModem = {
  id: number
  friendlyName: string
  comPort: string
  createdAt?: string
}

type ListenerStatusMap = Record<number, { active: boolean; loading: boolean }>

export default function Gsm() {
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [ports, setPorts] = useState<PortOption[]>([])
  const [portsStatus, setPortsStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [selectedName, setSelectedName] = useState('')
  const [step, setStep] = useState(1)
  const [testStatus, setTestStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [testMessage, setTestMessage] = useState('')
  const [scanStatus, setScanStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [scanMessage, setScanMessage] = useState('')
  const [saveStatus, setSaveStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [saveMessage, setSaveMessage] = useState('')
  const [statusData, setStatusData] = useState<ModemStatus | null>(null)
  const [statusState, setStatusState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [statusMessage, setStatusMessage] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  )
  const [savedModems, setSavedModems] = useState<SavedModem[]>([])
  const [savedModemsState, setSavedModemsState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [listenerStatus, setListenerStatus] = useState<ListenerStatusMap>({})

  const loadListenerStatus = useCallback(async (modemIds: number[]) => {
    for (const modemId of modemIds) {
      try {
        const response = await http.get<{ active: boolean }>('/modems/listener-status', {
          params: { modemId },
        })
        setListenerStatus((prev) => ({
          ...prev,
          [modemId]: { active: response.data.active, loading: false },
        }))
      } catch {
        setListenerStatus((prev) => ({
          ...prev,
          [modemId]: { active: false, loading: false },
        }))
      }
    }
  }, [])

  const handleStartListener = async (modemId: number) => {
    setListenerStatus((prev) => ({
      ...prev,
      [modemId]: { ...prev[modemId], loading: true },
    }))
    try {
      const response = await http.post<{ active: boolean }>('/modems/start-listener', { modemId })
      setListenerStatus((prev) => ({
        ...prev,
        [modemId]: { active: response.data.active, loading: false },
      }))
      if (response.data.active) {
        setToast({ message: 'Modem listener started successfully.', type: 'success' })
      } else {
        setToast({ message: 'Failed to start modem listener. Check console for details.', type: 'error' })
      }
    } catch {
      setListenerStatus((prev) => ({
        ...prev,
        [modemId]: { active: false, loading: false },
      }))
      setToast({ message: 'Failed to start modem listener.', type: 'error' })
    }
  }

  const handleDeleteModem = async (modemId: number, modemName: string) => {
    if (!confirm(`Are you sure you want to delete "${modemName}"? This will stop the listener and remove the modem.`)) {
      return
    }
    try {
      await http.delete(`/modems/${modemId}`)
      setToast({ message: 'Modem deleted successfully.', type: 'success' })
      await loadSavedModems()
    } catch {
      setToast({ message: 'Failed to delete modem.', type: 'error' })
    }
  }

  const loadSavedModems = async () => {
    setSavedModemsState('loading')
    try {
      const response = await http.get<SavedModem[]>('/modems')
      const data = Array.isArray(response.data) ? response.data : []
      setSavedModems(data)
      setSavedModemsState('idle')
      // Load listener status for all modems
      if (data.length > 0) {
        void loadListenerStatus(data.map((m) => m.id))
      }
    } catch {
      setSavedModemsState('error')
    }
  }


  useEffect(() => {
    let isActive = true

    if (!isDialogOpen) return

    const run = async () => {
      setPortsStatus('loading')
      try {
        const response = await http.get<PortOption[]>('/modems/ports')
        const data = Array.isArray(response.data) ? response.data : []
        if (isActive) {
          setPorts(data)
          setPortsStatus('idle')
        }
      } catch {
        if (isActive) {
          setPortsStatus('error')
        }
      }
    }

    void run()

    return () => {
      isActive = false
    }
  }, [isDialogOpen])

  useEffect(() => {
    void loadSavedModems()
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeout = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timeout)
  }, [toast])

  const portsDisabled = portsStatus === 'loading' || portsStatus === 'error' || ports.length === 0
  const portsHelper =
    portsStatus === 'loading'
      ? 'Loading ports...'
      : portsStatus === 'error'
        ? 'Unable to load ports.'
        : ports.length === 0
          ? 'No ports detected.'
          : ''
  const selectedPort = ports.find((port) => port.name === selectedName)?.port ?? ''
  const canTestModem = selectedName.length > 0 && selectedPort.length > 0

  const getSignalPercent = (signalQuality?: string) => {
    if (!signalQuality) return null
    const match = signalQuality.match(/RSSI\s+(\d+)/i)
    if (!match) return null
    const rssi = Number(match[1])
    if (Number.isNaN(rssi) || rssi === 99) return null
    return Math.max(0, Math.min(100, Math.round((rssi / 31) * 100)))
  }

  const loadStatus = async () => {
    if (!selectedPort) return
    setStatusState('loading')
    setStatusMessage('')
    try {
      const response = await http.post<ModemStatus>('/modems/status', { port: selectedPort })
      setStatusData(response.data)
      setStatusState('idle')
    } catch {
      setStatusState('error')
      setStatusMessage('Unable to read modem status.')
    }
  }

  const handleTestModem = async () => {
    if (!canTestModem) return
    setTestStatus('loading')
    setTestMessage('')
    setSaveStatus('idle')
    setSaveMessage('')
    setStatusData(null)
    setStatusState('idle')
    setStatusMessage('')

    try {
      let response = await http.post('/modems/test', { port: selectedPort, baudRate: 115200 })
      if (!response.data?.ok) {
        response = await http.post('/modems/test', { port: selectedPort, baudRate: 9600 })
      }
      setTestStatus('success')
      setTestMessage(
        `Modem responded at ${response.data?.baudRate ?? 'unknown'} baud.`
      )
      setStep(2)
      await loadStatus()
    } catch {
      setTestStatus('error')
      setTestMessage('Unable to test the modem at 115200 or 9600.')
    }
  }

  const handleScanPorts = async () => {
    setScanStatus('loading')
    setScanMessage('')
    try {
      const response = await http.post<PortOption[]>('/modems/test-all')
      const data = Array.isArray(response.data) ? response.data : []
      setPorts(data)
      const okCount = data.filter((item) => item.ok).length
      setScanMessage(okCount ? `Found ${okCount} responsive port(s).` : 'No responsive ports found.')
      setScanStatus('idle')
    } catch {
      setScanStatus('error')
      setScanMessage('Unable to test ports.')
    }
  }

  const handleSaveModem = async () => {
    if (!canTestModem) return
    setSaveStatus('loading')
    setSaveMessage('')
    try {
      await http.post('/modems', {
        comPort: selectedPort,
        friendlyName: selectedName,
      })
      setSaveStatus('success')
      setSaveMessage('Modem saved.')
      setToast({ message: 'Modem saved successfully.', type: 'success' })
      setIsDialogOpen(false)
      await loadSavedModems()
    } catch {
      setSaveStatus('error')
      setSaveMessage('Unable to save modem.')
      setToast({ message: 'Unable to save modem.', type: 'error' })
    }
  }

  const testBadge =
    testStatus === 'loading'
      ? 'Testing...'
      : testStatus === 'success'
        ? 'Test passed'
        : testStatus === 'error'
          ? 'Test failed'
          : 'Not tested'

  const testBadgeStyle =
    testStatus === 'success'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
      : testStatus === 'error'
        ? 'border-destructive/40 bg-destructive/10 text-destructive'
        : 'border-border bg-muted/40 text-muted-foreground'

  return (
    <div className='space-y-8'>
      {toast ? (
        <div className='fixed right-6 top-6 z-50'>
          <div
            className={`rounded-2xl border px-4 py-3 text-sm shadow-lg ${
              toast.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            {toast.message}
          </div>
        </div>
      ) : null}
      <section className='rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]'>
        <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>GSM</p>
        <h1 className='mt-3 text-3xl font-semibold text-foreground'>GSM Gateway</h1>
        <p className='mt-2 max-w-xl text-sm text-muted-foreground'>
          Connect SIM devices, monitor signal strength, and route outbound messages.
        </p>
        <div className='mt-5 flex flex-wrap gap-3'>
          <Dialog
            open={isDialogOpen}
            onOpenChange={(open) => {
              setIsDialogOpen(open)
              if (!open) {
                setStep(1)
                setSelectedName('')
                setTestStatus('idle')
                setTestMessage('')
                setSaveStatus('idle')
                setSaveMessage('')
                setStatusData(null)
                setStatusState('idle')
                setStatusMessage('')
              }
            }}
          >
            <DialogTrigger asChild>
              <Button>Add new modem</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add new modem</DialogTitle>
                <DialogDescription>
                  Register a GSM modem to start routing SMS traffic.
                </DialogDescription>
              </DialogHeader>
              <div className='flex items-center gap-3'>
                <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      step >= 1 ? 'border-primary text-foreground' : 'border-border'
                    }`}
                  >
                    1
                  </span>
                  <span className={step >= 1 ? 'text-foreground' : undefined}>Select modem</span>
                </div>
                <span className='h-px flex-1 bg-border' />
                <div className='flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      step >= 2 ? 'border-primary text-foreground' : 'border-border'
                    }`}
                  >
                    2
                  </span>
                  <span className={step >= 2 ? 'text-foreground' : undefined}>Diagnostics</span>
                </div>
              </div>
              <div className='grid gap-4'>
                {step === 1 ? (
                  <div className='grid gap-2'>
                    <Label htmlFor='modemName'>Modem name</Label>
                    <Select
                      id='modemName'
                      value={selectedName}
                      onChange={(event) => setSelectedName(event.target.value)}
                      disabled={portsDisabled}
                    >
                      <option value=''>
                        {portsStatus === 'loading' ? 'Loading ports...' : 'Select modem name'}
                      </option>
                      {ports.map((port) => (
                        <option key={`${port.port}-name`} value={port.name}>
                          {port.name}
                        </option>
                      ))}
                    </Select>
                    {portsHelper ? (
                      <p
                        className={`text-xs ${
                          portsStatus === 'error' ? 'text-destructive' : 'text-muted-foreground'
                        }`}
                      >
                        {portsHelper}
                      </p>
                    ) : null}
                    <div className='flex flex-wrap items-center gap-2'>
                      <div
                        className={`inline-flex w-fit rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${testBadgeStyle}`}
                      >
                        {portsStatus === 'loading'
                          ? 'Loading ports'
                          : portsStatus === 'error'
                            ? 'Ports error'
                            : 'Ports ready'}
                      </div>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={handleScanPorts}
                        disabled={scanStatus === 'loading'}
                      >
                        {scanStatus === 'loading' ? 'Testing...' : 'Test all ports'}
                      </Button>
                    </div>
                    {scanMessage ? (
                      <p
                        className={`text-xs ${
                          scanStatus === 'error' ? 'text-destructive' : 'text-muted-foreground'
                        }`}
                      >
                        {scanMessage}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className='grid gap-3 rounded-2xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground'>
                    <div>
                      <div className='flex items-center justify-between gap-3'>
                        <div>
                          <div className='text-xs uppercase tracking-[0.2em]'>Selected modem</div>
                          <div className='mt-2 text-foreground'>{selectedName || 'No modem selected'}</div>
                          {selectedPort ? (
                            <div className='mt-1 text-xs text-muted-foreground'>Port: {selectedPort}</div>
                          ) : null}
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase ${testBadgeStyle}`}>
                          {testBadge}
                        </span>
                      </div>
                    </div>
                    {testMessage ? (
                      <div
                        className={`text-xs ${
                          testStatus === 'error' ? 'text-destructive' : 'text-foreground'
                        }`}
                      >
                        {testMessage}
                      </div>
                    ) : null}
                    {saveMessage ? (
                      <div
                        className={`text-xs ${
                          saveStatus === 'error' ? 'text-destructive' : 'text-foreground'
                        }`}
                      >
                        {saveMessage}
                      </div>
                    ) : null}
                    <div className='grid gap-2 rounded-xl border border-border bg-background/60 p-3'>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='text-xs uppercase tracking-[0.2em]'>Modem status</span>
                        <Button
                          size='icon'
                          variant='outline'
                          onClick={loadStatus}
                          disabled={statusState === 'loading' || !selectedPort}
                          aria-label='Refresh modem status'
                          title='Refresh'
                        >
                          <RefreshCw
                            className={statusState === 'loading' ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                          />
                        </Button>
                      </div>
                      {statusState === 'loading' ? (
                        <div className='text-xs text-muted-foreground'>Checking modem status...</div>
                      ) : statusState === 'error' ? (
                        <div className='text-xs text-destructive'>{statusMessage}</div>
                      ) : (
                        <div className='grid gap-2 text-xs text-muted-foreground'>
                          <div className='grid gap-2'>
                            <div className='flex items-center justify-between gap-2'>
                              <span>Signal quality</span>
                              <span className='text-foreground'>
                                {statusData?.signalQuality ?? 'Unknown'}
                              </span>
                            </div>
                            {(() => {
                              const percent = getSignalPercent(statusData?.signalQuality)
                              if (percent === null) return null
                              return (
                                <div className='flex items-center gap-2'>
                                  <div className='h-2 flex-1 overflow-hidden rounded-full bg-muted'>
                                    <div
                                      className='h-full rounded-full bg-primary/70 transition-[width]'
                                      style={{ width: `${percent}%` }}
                                    />
                                  </div>
                                  <span className='text-xs text-foreground'>{percent}%</span>
                                </div>
                              )
                            })()}
                          </div>
                          <div className='flex items-center justify-between gap-2'>
                            <span>SIM card status</span>
                            <span className='text-foreground'>{statusData?.simStatus ?? 'Unknown'}</span>
                          </div>
                          <div className='flex items-center justify-between gap-2'>
                            <span>SIM number</span>
                            <span className='text-foreground'>{statusData?.simNumber ?? 'Unknown'}</span>
                          </div>
                          <div className='flex items-center justify-between gap-2'>
                            <span>Network supplier</span>
                            <span className='text-foreground'>
                              {statusData?.networkSupplier ?? 'Unknown'}
                            </span>
                          </div>
                          <div className='flex items-center justify-between gap-2'>
                            <span>Network status</span>
                            <span className='text-foreground'>
                              {statusData?.networkStatus ?? 'Unknown'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant='outline'>Cancel</Button>
                </DialogClose>
                <div className='flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end'>
                  {step === 2 ? (
                    <Button type='button' variant='outline' onClick={() => setStep(1)}>
                      Back
                    </Button>
                  ) : null}
                  <Button
                    type='button'
                    onClick={testStatus === 'success' ? handleSaveModem : handleTestModem}
                    disabled={!canTestModem || testStatus === 'loading' || saveStatus === 'loading'}
                  >
                    {testStatus === 'loading'
                      ? 'Testing...'
                      : saveStatus === 'loading'
                        ? 'Saving...'
                        : testStatus === 'success'
                          ? 'Save Modem'
                          : 'Test Modem'}
                  </Button>
                </div>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </section>

      <section className='grid gap-6 lg:grid-cols-[1.4fr_0.6fr]'>
        <div className='grid gap-6'>
          <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
            <div className='flex items-center justify-between gap-4'>
              <div>
                <h3 className='text-lg font-semibold text-foreground'>Saved modems</h3>
                <p className='text-sm text-muted-foreground'>
                  Keep track of registered GSM devices for routing.
                </p>
              </div>
              <Button
                variant='outline'
                size='icon'
                onClick={loadSavedModems}
                disabled={savedModemsState === 'loading'}
                aria-label='Refresh saved modems'
                title='Refresh'
              >
                <RefreshCw
                  className={savedModemsState === 'loading' ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                />
              </Button>
            </div>
            <div className='mt-4'>
              {savedModemsState === 'error' ? (
                <div className='rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
                  Unable to load saved modems.
                </div>
              ) : savedModems.length === 0 ? (
                <div className='rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground'>
                  No modems listed yet. Add one to begin routing.
                </div>
              ) : (
                <div className='grid gap-3'>
                  {savedModems.map((modem) => {
                    const status = listenerStatus[modem.id]
                    const isActive = status?.active ?? false
                    const isLoading = status?.loading ?? false

                    return (
                      <div
                        key={modem.id}
                        className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-4 shadow-[0_3px_0_0_rgba(0,0,0,0.8)]'
                      >
                        <div className='flex items-center gap-3'>
                          <div
                            className={`h-2.5 w-2.5 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                            }`}
                            title={isActive ? 'Listener active' : 'Listener inactive'}
                          />
                          <div>
                            <div className='text-sm font-semibold text-foreground'>
                              {modem.friendlyName}
                            </div>
                            <div className='text-xs text-muted-foreground'>
                              Port: {modem.comPort}
                              <span className='ml-2'>
                                {isActive ? (
                                  <span className='text-emerald-600'>Active</span>
                                ) : (
                                  <span className='text-muted-foreground'>Inactive</span>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className='flex items-center gap-2'>
                          {!isActive && (
                            <Button
                              size='sm'
                              variant='outline'
                              onClick={() => handleStartListener(modem.id)}
                              disabled={isLoading}
                              title='Start listener'
                            >
                              {isLoading ? (
                                <RefreshCw className='h-4 w-4 animate-spin' />
                              ) : (
                                <Play className='h-4 w-4' />
                              )}
                              <span className='ml-1'>Start</span>
                            </Button>
                          )}
                          <Button size='sm' variant='outline' asChild>
                            <Link to={`/gsm/${modem.id}/sms`}>SMS</Link>
                          </Button>
                          <Button size='sm' variant='outline' asChild>
                            <Link to={`/gsm/${modem.id}/events`}>Events</Link>
                          </Button>
                          <Button size='sm' variant='outline' asChild title='SQL Connector'>
                            <Link to={`/gsm/${modem.id}/sql`}>
                              <Database className='h-4 w-4' />
                            </Link>
                          </Button>
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => handleDeleteModem(modem.id, modem.friendlyName)}
                            title='Delete modem'
                            className='text-destructive hover:bg-destructive/10'
                          >
                            <Trash2 className='h-4 w-4' />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className='grid gap-6'>
          <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
            <h3 className='text-lg font-semibold text-foreground'>GSM health tips</h3>
            <p className='text-sm text-muted-foreground'>
              Keep diagnostics steady and avoid dropped messages.
            </p>
            <ul className='mt-4 space-y-3 text-sm text-muted-foreground'>
              <li className='flex items-center justify-between'>
                <span>Run modem tests after device restarts</span>
                <span className='text-xs'>Recommended</span>
              </li>
              <li className='flex items-center justify-between'>
                <span>Monitor signal quality during peak hours</span>
                <span className='text-xs'>Daily</span>
              </li>
              <li className='flex items-center justify-between'>
                <span>Refresh status before routing bulk SMS</span>
                <span className='text-xs'>Best practice</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
