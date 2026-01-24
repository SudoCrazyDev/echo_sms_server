import { Button } from '@/components/ui/button'

type LoadingScreenProps = {
  status: 'loading' | 'error'
  message?: string
  onRetry?: () => void
  isExiting?: boolean
  retryCount?: number
}

export default function LoadingScreen({
  status,
  message,
  onRetry,
  isExiting = false,
  retryCount = 0,
}: LoadingScreenProps) {
  return (
    <div
      className={`fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-background px-6 py-10 transition-opacity duration-500 ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className='relative w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm'>
        <div className='flex items-center gap-3'>
          <div className='flex h-10 w-10 items-center justify-center rounded-full border border-border bg-muted'>
            <span className='text-sm font-semibold text-muted-foreground'>ES</span>
          </div>
          <div>
            <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
              Echo SMS Server
            </p>
            <h1 className='text-xl font-semibold'>Preparing your workspace</h1>
          </div>
        </div>

        <div className='mt-6 flex items-center gap-3'>
          <div className='h-3 w-3 animate-bounce rounded-full bg-primary' />
          <div className='h-3 w-3 animate-bounce rounded-full bg-primary/70 [animation-delay:150ms]' />
          <div className='h-3 w-3 animate-bounce rounded-full bg-primary/40 [animation-delay:300ms]' />
          <p className='text-sm text-muted-foreground'>
            {status === 'loading' ? 'Checking API health...' : 'API unreachable'}
          </p>
        </div>

        {message ? <p className='mt-3 text-sm text-muted-foreground'>{message}</p> : null}

        {retryCount > 0 ? (
          <div className='mt-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700'>
            <span className='flex h-5 w-5 items-center justify-center rounded-full bg-amber-200 text-[10px] font-semibold'>
              {retryCount}
            </span>
            <span>
              {retryCount === 1 ? 'Retry attempt' : 'Retry attempts'} — auto-retrying every 3s
            </span>
          </div>
        ) : null}

        {status === 'error' ? (
          <div className='mt-4 flex flex-col gap-3'>
            <Button onClick={onRetry}>Retry now</Button>
            <p className='text-xs text-muted-foreground'>
              Ensure the Adonis API is running on <span className='font-medium'>http://localhost:3333</span>.
            </p>
          </div>
        ) : (
          <div className='mt-6 h-2 w-full overflow-hidden rounded-full bg-muted'>
            <div className='h-full w-1/3 animate-[shimmer_2.2s_linear_infinite] bg-primary/40' />
          </div>
        )}
      </div>
    </div>
  )
}
