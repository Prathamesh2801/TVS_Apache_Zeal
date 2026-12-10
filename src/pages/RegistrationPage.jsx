import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router'
import { HiArrowPath, HiOutlineDocumentText } from 'react-icons/hi2'
import { api } from '../services/api'
import { TERMS, draft, clearDraft, loadTermsPage } from '../services/terms'
import Frame from '../components/Frame'

const POLL_MS = 2000
const RESET_MS = 5000
const KEY = 'tvs-record-id' // survives a refresh mid-race so the record isn't orphaned
const TITLES = { Created: 'READY?', Start: 'RACE ON', Complete: 'FINISHED', Cancelled: 'CANCELLED' }
const fmt = (v) => +Number(v).toFixed(1)

const bar =
  'w-65 bar-gradient px-4 py-1 text-center text-label uppercase leading-snug wrap-anywhere placeholder:text-white focus:outline-none focus:shadow-[0_2px_0_var(--color-cream)]'
const pill =
  'min-w-22 cursor-pointer rounded-full border-2 border-white bg-brand px-4 py-0.75 text-label disabled:cursor-wait disabled:opacity-50'

export default function RegistrationPage() {
  const [record, setRecord] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [agreed, setAgreed] = useState(draft.agreed) // T&C tick; SUBMIT stays disabled until it's ticked
  const navigate = useNavigate()
  const status = record?.Status

  function show(r) {
    if (r?.Status === 'Restart') r = null // Restart is final: the game resets, the tablet takes the next rider
    setRecord(r)
    if (r) localStorage.setItem(KEY, r.id)
    else localStorage.removeItem(KEY)
  }

  useEffect(() => {
    loadTermsPage() // warm the T&C reader so opening it is instant
    const id = localStorage.getItem(KEY)
    if (id) api('GET', { id }).then(show, () => show(null))
  }, [])

  // The game moves Start -> Complete on its own; watch for it.
  useEffect(() => {
    if (status !== 'Start') return
    const t = setInterval(
      () => api('GET', { id: record.id }).then((r) => (setError(''), show(r)), (e) => setError(e.message)),
      POLL_MS,
    )
    return () => clearInterval(t)
  }, [status, record?.id])

  // Cancelled: show it briefly, then back to a blank form. (Complete waits for RESTART, which
  // is what tells the game to reset.)
  useEffect(() => {
    if (status !== 'Cancelled') return
    const t = setTimeout(() => show(null), RESET_MS)
    return () => clearTimeout(t)
  }, [status])

  async function run(call) {
    setBusy(true)
    setError('')
    try {
      show(await call())
    } catch (e) {
      setError(e.message)
      // e.g. 409: the record moved on elsewhere. Resync so the screen can't get stuck.
      if (record) api('GET', { id: record.id }).then(show, () => show(null))
    } finally {
      setBusy(false)
    }
  }

  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const Name = form.get('name').trim()
    if (!Name) return setError('Please enter a name')
    // Indian numbers: the rider types the 10 digits. Registered: the next rider starts from a blank form.
    run(() => api('POST', { Name, Phone: `+91${form.get('phone')}` }).then((r) => (clearDraft(), setAgreed(false), r)))
  }

  const setStatus = (Status) => run(() => api('PUT', { id: record.id, Status }))

  return (
    <Frame variant="reg">
      <AnimatePresence mode="wait">
        <motion.section
          key={status ?? 'form'}
          className="flex w-full flex-col items-center gap-3.5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.25 }}
        >
          <h1 className="mb-3.5 text-center text-title leading-none">{TITLES[status] ?? 'REGISTRATION'}</h1>

          {!record && (
            <form onSubmit={submit} className="flex flex-col items-center gap-3.5">
              {/* defaultValue/onInput: the draft keeps what was typed while the rider reads the T&C */}
              <input
                className={bar}
                name="name"
                placeholder="NAME:"
                aria-label="Name"
                required
                maxLength={40}
                autoComplete="off"
                defaultValue={draft.name}
                onInput={(e) => (draft.name = e.target.value)}
              />
              {/* 10-digit Indian mobile number; +91 is added on submit. Non-digits are dropped as typed.
                  autoComplete off: a shared kiosk must not suggest the previous rider's number. */}
              <label className="relative">
              {/* fixed +91 so riders don't type the country code themselves */}
              <span aria-hidden className="pointer-events-none absolute top-1/2 left-7 -translate-y-1/2 text-label">+91</span>
              <input
                className={bar}
                name="phone"
                placeholder="CONTACT NO:"
                aria-label="Contact number"
                required
                type="tel"
                inputMode="tel"
                autoComplete="off"
                pattern="[0-9]{10}"
                title="Enter your 10-digit mobile number"
                defaultValue={draft.phone}
                // digits only, max 10; a pasted +91 / 0 prefix is dropped (no maxLength: it would cut a paste before this cleans it)
                onInput={(e) => { draft.phone = e.target.value = e.target.value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '').slice(0, 10) }}
              />
              </label>
              {/* wording and PDF from config.js (TERMS); the link opens the in-app reader (#/terms) */}
              <div className="mt-2 flex w-65 flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-head">
                <input
                  type="checkbox"
                  id="terms"
                  className="size-4 shrink-0 cursor-pointer accent-brand"
                  checked={agreed}
                  onChange={(e) => setAgreed((draft.agreed = e.target.checked))}
                />
                <label htmlFor="terms" className="cursor-pointer">{TERMS.TEXT}</label>
                {/* a real button, not a text link, so riders see they can open the T&C */}
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-1 rounded-full border-2 border-cream px-2.5 py-0.5 text-cream active:bg-cream active:text-ink"
                  onClick={() => navigate('/terms')}
                >
                  <HiOutlineDocumentText className="shrink-0" /> {TERMS.LINK_TEXT}
                </button>
              </div>
              <button className={`${pill} mt-4`} disabled={busy || !agreed}>SUBMIT</button>
            </form>
          )}

          {status === 'Created' && (
            <>
              <p className={bar}>{record.Name}</p> {/* no phone on the public screen */}
              <div className="mt-6 flex gap-4">
                <button className={pill} disabled={busy} onClick={() => setStatus('Start')}>START</button>
                <button className={`${pill} bg-transparent`} disabled={busy} onClick={() => setStatus('Cancelled')}>CANCEL</button>
              </div>
            </>
          )}

          {status === 'Start' && (
            <>
              <p className={bar}>{record.Name}</p>
              <p className="animate-pulse text-label text-cream">Race in progress…</p>
              {/* The backend only allows Restart after Complete, so it unlocks when the game reports the finish. */}
              <button className={`${pill} mt-6 flex items-center gap-1.5`} disabled>
                <HiArrowPath /> RESTART
              </button>
              <p className="text-head text-cream/70">Unlocks when the race finishes</p>
            </>
          )}

          {status === 'Complete' && (
            <>
              <p className={bar}>{record.Name}</p>
              <p className={bar}>LAPS: {fmt(record.Total_Laps)}</p>
              <p className={bar}>SPEED: {fmt(record.Average_Speed)}</p>
              <p className={bar}>DISTANCE: {fmt(record.Total_Distance)}</p>
              <button className={`${pill} mt-6 flex items-center gap-1.5`} disabled={busy} onClick={() => setStatus('Restart')}>
                <HiArrowPath /> RESTART
              </button>
            </>
          )}

          {status === 'Cancelled' && <p className={bar}>{record.Name}</p>}
        </motion.section>
      </AnimatePresence>

      {error && <p className="mt-3 text-center text-head text-cream" role="alert">{error}</p>}
    </Frame>
  )
}
