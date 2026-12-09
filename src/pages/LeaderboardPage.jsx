import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, animate as animateValue, motion, useAnimate } from 'framer-motion'
import { HiSpeakerWave } from 'react-icons/hi2'
import { getLeaderboard } from '../services/api'
import { newEntrants } from '../utils/newEntrants'
import Frame from '../components/Frame'
import goodRunSound from '../assets/sounds/J_good-run.mp3'
import newLeaderSound from '../assets/sounds/J_new-leader.mp3'

const TOP = 5 // all-time board
const RECENT = 5 // last 5 finishers outside the top 5, newest first, with their real all-time rank
const POLL_MS = 3000
const COLS = ['Rank', 'Name', 'Laps', 'Speed', 'Distance']
const DIVIDERS = [3.7, 13.9, 48.3, 63.9, 79.4, 94.9] // column edges (% of width) from the design
const fmt = (v) => +Number(v).toFixed(1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ids = (rows) => new Set(rows.map((r) => r.id))
const goodRun = new Audio(goodRunSound) // every new finisher, during the rank steps
const newLeader = new Audio(newLeaderSound) // bonus right after it, only for a new top 5
const secs = (a, fallback) => (Number.isFinite(a.duration) ? a.duration : fallback)
// Resolves once the sound has finished (at once if it isn't playing). Capped, so a sound that never
// reports its end can't freeze the board.
const finished = (a) =>
  a.paused
    ? Promise.resolve()
    : new Promise((r) => {
        ;['ended', 'pause', 'error'].forEach((e) => a.addEventListener(e, r, { once: true }))
        setTimeout(r, (secs(a, 10) - a.currentTime + 1) * 1000)
      })

// Vertical layout of each board in --spacing units; must match the classes below (header h-6.5 + mb-3,
// rows h-6.5 + GAP_U). Both boards always reserve 5 rows, so nothing moves as riders arrive.
// The whole .lb-table (top board with header + "RECENT RIDERS" heading + recent rows + pb) is 99.5 units: see index.css.
const HEADER_U = 9.5
const ROW_H = 6.5
const GAP_U = 1.5
const PITCH = ROW_H + GAP_U
const ROWS_U = TOP * PITCH

const spring = { type: 'spring', stiffness: 260, damping: 30 }

// Same column edges as DIVIDERS: 3.7% left pad, 5.1% right pad, fr = column widths.
// No position class here: real rows add `relative`, the flying card `absolute`.
// Cells never cut their text: one line, and fitCells shrinks any that is wider than its column.
const row =
  'grid grid-cols-[10.2fr_34.4fr_15.6fr_15.5fr_15.5fr] items-center pl-[3.7%] pr-[5.1%] text-center font-bold italic [&>span]:overflow-hidden [&>span]:whitespace-nowrap [&>span]:px-1'
// Names may wrap to a second line (full row height) before fitCells shrinks them.
const nameCell = 'flex h-full items-center justify-center whitespace-normal! leading-none [overflow-wrap:anywhere]'
const latestRow = 'animate-glow outline-2 -outline-offset-2 outline-cream'

// Shrink the font of any cell whose text doesn't fit its column (or, for a wrapping name, the row
// height): long names, big numbers, narrow screens. Data is never cut. A few passes, since the
// ratio is approximate (padding, rounding, rewrapping).
function fitCells(root) {
  root?.querySelectorAll('[data-fit] > span').forEach((el) => {
    el.style.fontSize = ''
    for (let i = 0; i < 4 && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight); i++) {
      const k = Math.min(el.clientWidth / el.scrollWidth, el.clientHeight / el.scrollHeight)
      el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * k - 0.5}px`
    }
  })
}

// Rank number that rolls in whenever it changes. `fast`: the flying card's counter, which ticks
// quickly, so the roll must finish well within a step.
function RankCell({ rank, roll, fast }) {
  return (
    <span role="cell">
      <motion.span
        key={rank}
        className="inline-block"
        initial={roll ? { y: '-100%', opacity: 0 } : false}
        animate={{ y: 0, opacity: 1 }}
        transition={fast ? { duration: 0.14, ease: 'easeOut' } : spring}
      >
        {rank}
      </motion.span>
    </span>
  )
}

// One table: column header (unless `bare`) + up to 5 rows. `fresh`: ids that just arrived (slide in +
// light sweep); `landed`: the introduced rider, whose row appears in place under the flying card.
function Board({ label, rows, fresh, landed, roll, bare, boardRef, children }) {
  return (
    <div ref={boardRef} className="relative w-full" role="table" aria-label={label}>
      {DIVIDERS.map((x) => (
        <i key={x} className="divider-fade absolute -top-1 bottom-0 w-0.5" style={{ left: `${x}%` }} />
      ))}
      {!bare && (
        <div className={`relative ${row} mb-3 h-6.5 border-y-2 border-[#bbb] bg-brand text-rowhead`} role="row" data-fit>
          {COLS.map((c) => <span key={c} role="columnheader">{c}</span>)}
        </div>
      )}
      <div className="relative" style={{ minHeight: `calc(var(--spacing) * ${ROWS_U})` }}>
        {/* initial={false}: no entry animation on first load. popLayout: leaving rows animate out
            while the rest reflow immediately. */}
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((r) => {
            const isNew = fresh.has(r.id)
            const isLanded = r.id === landed
            return (
              <motion.div
                key={r.id}
                layout // everyone else glides to their new position
                initial={isLanded ? false : { opacity: 0, x: '-25%', scale: 0.96 }} // other newcomers slide in
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: '25%', transition: { duration: 0.35 } }} // pushed out
                transition={{ ...spring, delay: isNew && !isLanded ? 0.15 : 0 }}
                className={`relative ${row} row-gradient h-6.5 overflow-hidden text-row ${r.Is_Latest ? latestRow : ''}`}
                style={{ marginBottom: `calc(var(--spacing) * ${GAP_U})` }}
                role="row"
                data-fit
                aria-current={r.Is_Latest || undefined}
              >
                {isNew && (
                  // one cream light sweep across the newcomer's row
                  <motion.i
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,transparent_30%,rgb(247_226_191/0.55)_50%,transparent_70%)]"
                    initial={{ x: '-100%' }}
                    animate={{ x: '100%' }}
                    transition={{ duration: 1.1, delay: isLanded ? 0.1 : 0.45, ease: 'easeInOut' }}
                  />
                )}
                <RankCell rank={r.Rank} roll={roll} />
                <span role="cell" className={nameCell}>{r.Name}</span>
                <span role="cell">{fmt(r.Total_Laps)}</span>
                <span role="cell">{fmt(r.Average_Speed)}</span>
                <span role="cell">{fmt(r.Total_Distance)}</span>
              </motion.div>
            )
          })}
        </AnimatePresence>
        {children}
      </div>
    </div>
  )
}

const EMPTY = { top: [], recent: [], freshTop: new Set(), freshRecent: new Set(), landedTop: null, landedRecent: null }

export default function LeaderboardPage() {
  const [board, setBoard] = useState(null) // EMPTY's shape once loaded
  const [intro, setIntro] = useState(null) // { star, data, addedTop, addedRecent } while the entrance runs
  const [shownRank, setShownRank] = useState(1) // the flying card's counter
  const [counting, setCounting] = useState(false) // fast count past the top 5: plain number, no roll
  const [soundBlocked, setSoundBlocked] = useState(false)
  const prev = useRef(null) // { top, recent } id sets shown at the last update; null until the first load
  const settled = useRef(false) // false during the first render with data: no animations then
  const busy = useRef(false) // an entrance is running; polls wait in `queued`
  const queued = useRef(null)
  const unitRef = useRef(null) // 100 --spacing units tall: measures 1 unit in px
  const topRef = useRef(null)
  const recentRef = useRef(null)
  const [scope, animate] = useAnimate()

  // Never restarts a sound mid-play: waits for it to finish first. Resolves once playback has actually
  // started (or was blocked), so the animation can be timed from the real start.
  async function play(audio) {
    await finished(audio)
    audio.currentTime = 0
    await audio.play().catch(() => setSoundBlocked(true))
  }

  function commit(data, addedTop, addedRecent, landed = {}) {
    setBoard({
      ...data,
      freshTop: ids(addedTop),
      freshRecent: ids(addedRecent),
      landedTop: landed.top ?? null,
      landedRecent: landed.recent ?? null,
    })
  }

  // Apply one update. A new latest finisher gets the full entrance (with sound); anything else
  // (e.g. two finishers between polls) just slides in.
  function process(data) {
    const addedTop = newEntrants(prev.current?.top, data.top)
    const addedRecent = newEntrants(prev.current?.recent, data.recent)
    prev.current = { top: ids(data.top), recent: ids(data.recent) }
    const star = [...addedTop, ...addedRecent].find((r) => r.Is_Latest) // a top 5 rider isn't in recent
    if (star) {
      busy.current = true
      setIntro({ star, data, addedTop, addedRecent })
    } else {
      commit(data, addedTop, addedRecent)
    }
  }
  const processRef = useRef(process)
  processRef.current = process

  // Browsers block audio until the page gets a tap (unless the kiosk browser allows autoplay).
  // A silent test play finds out up front, so the operator can unlock it before the first finisher.
  useEffect(() => {
    goodRun.volume = 0
    goodRun
      .play()
      .then(() => goodRun.pause(), () => setSoundBlocked(true))
      .finally(() => { goodRun.volume = 1; goodRun.currentTime = 0 })
  }, [])

  useEffect(() => {
    // A failed poll keeps the last good boards on screen; a poll during an entrance waits for it.
    const load = () =>
      getLeaderboard(TOP, RECENT).then((data) => {
        if (busy.current) queued.current = data
        else processRef.current(data)
      }, console.error)
    load()
    const t = setInterval(load, POLL_MS)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (board) settled.current = true
  }, [board])

  // fit after every render that can change cell text (rows, the flying card) and on resize/rotate
  useLayoutEffect(() => fitCells(scope.current), [board, intro, scope])
  useEffect(() => {
    const onResize = () => fitCells(scope.current)
    addEventListener('resize', onResize)
    return () => removeEventListener('resize', onResize)
  }, [scope])

  // The entrance: big spotlight -> shrinks into the rank 1 slot as good-run starts -> steps down
  // 1, 2, 3… in time with the sound, landing as it ends: on their top 5 slot, or (ranked lower) past
  // the top 5 onto the head of the recent board -> boards update underneath -> hand-off.
  // A new top 5 then gets the new-leader bonus.
  useEffect(() => {
    if (!intro) return
    const { star, data, addedTop, addedRecent } = intro
    const unit = unitRef.current.offsetHeight / 100
    const topSlot = (i) => topRef.current.offsetTop + (HEADER_U + PITCH * i) * unit
    const topIdx = data.top.findIndex((r) => r.id === star.id)
    const inTop = topIdx >= 0
    const steps = inTop ? topIdx : data.top.length - 1 // slots stepped through on the top board
    const finalY = inTop ? topSlot(topIdx) : recentRef.current.offsetTop // newest: first recent row (no header)

    ;(async () => {
      setShownRank(1)
      setCounting(false)
      await Promise.all([
        animate('.lb-dim', { opacity: 1 }, { duration: 0.3 }),
        animate('.lb-spot', { opacity: [0, 1], scale: [0.5, 1] }, { type: 'spring', stiffness: 220, damping: 16 }),
      ])
      await sleep(800) // hold the spotlight

      // good-run plays from the drop to the landing; the steps share its length
      await play(goodRun)
      const drop = 0.35
      const rest = Math.max(secs(goodRun, 2.6) - drop, 0.6)
      const per = rest / (steps + (inTop ? 0 : 2)) // the jump past the top 5 takes two steps' time

      // shrink the spotlight into the rank 1 slot
      animate('.lb-spot', { opacity: 0, scale: 0.3 }, { duration: drop, ease: 'easeIn' })
      animate('.lb-dim', { opacity: 0 }, { duration: drop })
      await animate('.lb-fly', { opacity: [0, 1], scale: [1.25, 1], y: topSlot(0) }, { duration: drop, ease: 'easeOut' })

      if (steps === 0 && inTop) await sleep(rest * 1000) // rank 1: hold the top slot while the sound plays
      for (let i = 1; i <= steps; i++) {
        setShownRank(i + 1)
        await animate('.lb-fly', { y: i === topIdx ? finalY : topSlot(i) }, { duration: per, ease: 'easeInOut' })
      }
      if (!inTop) {
        // past the top 5 to the recent board, the counter running fast to the real rank
        setCounting(true)
        const from = (data.top.at(-1)?.Rank ?? 0) + 1
        const counter = animateValue(from, star.Rank, { duration: per * 2, onUpdate: (v) => setShownRank(Math.round(v)) })
        await animate('.lb-fly', { y: finalY }, { duration: per * 2, ease: 'easeInOut' })
        await counter
      }

      // the rows underneath make room, the pushed-out row leaves
      commit(data, addedTop, addedRecent, inTop ? { top: star.id } : { recent: star.id })
      const bonus = inTop && finished(goodRun).then(() => play(newLeader)) // bonus, right as good-run ends
      await sleep(500)
      setIntro(null) // the real row now sits exactly under the card
      await bonus
      await Promise.all([finished(goodRun), finished(newLeader)]) // every sound plays out before the next rider
      busy.current = false
      if (queued.current) {
        const next = queued.current
        queued.current = null
        processRef.current(next)
      }
    })()
  }, [intro, animate])

  const star = intro?.star
  const b = board ?? EMPTY

  return (
    <MotionConfig reducedMotion="user">
      <Frame variant="lb">
        <h1 className="title-rule mt-6 mb-6 px-1 py-1.5 text-[calc(var(--spacing)*8.5)] font-bold italic leading-none">
          LEADERBOARD
        </h1>

        <div ref={scope} className="lb-table relative w-[96%] pb-1" aria-label="Leaderboard">
          <i ref={unitRef} aria-hidden className="pointer-events-none invisible absolute h-[calc(var(--spacing)*100)] w-0" />

          <Board label="Top 5" rows={b.top} fresh={b.freshTop} landed={b.landedTop} roll={settled.current} boardRef={topRef}>
            {board && b.top.length === 0 && !star && <p className="mt-6 text-center text-label text-cream">No riders yet. Be the first!</p>}
          </Board>

          <h2 className="mt-1.5 mb-3 text-center text-[calc(var(--spacing)*4.5)] font-bold italic leading-none tracking-wider text-cream">
            RECENT RIDERS
          </h2>

          <Board label="Recent riders" rows={b.recent} fresh={b.freshRecent} landed={b.landedRecent} roll={settled.current} bare boardRef={recentRef} />

          {star && (
            <>
              <div className="lb-dim pointer-events-none absolute inset-x-0 -top-2 -bottom-2 z-10 bg-ink/70 opacity-0" aria-hidden />

              {/* Spotlight: the new rider, big */}
              <div className="lb-spot absolute inset-x-0 top-6 z-30 mx-auto flex w-80 flex-col items-center gap-1.5 border-y-2 border-cream bar-gradient py-4 opacity-0" role="status">
                <span className="text-head tracking-widest text-cream">NEW RIDER</span>
                <span className="max-w-full truncate px-4 text-title font-bold italic leading-tight">{star.Name}</span>
                <span className="text-label font-bold italic">
                  LAPS {fmt(star.Total_Laps)} · SPEED {fmt(star.Average_Speed)} · DIST {fmt(star.Total_Distance)}
                </span>
              </div>

              {/* Flying card: shares the row's look so it hands over to the real row seamlessly */}
              <div className={`lb-fly ${row} row-gradient ${latestRow} absolute inset-x-0 top-0 z-20 h-6.5 overflow-hidden text-row opacity-0`} aria-hidden data-fit>
                <RankCell rank={shownRank} roll={!counting} fast />
                <span className={nameCell}>{star.Name}</span>
                <span>{fmt(star.Total_Laps)}</span>
                <span>{fmt(star.Average_Speed)}</span>
                <span>{fmt(star.Total_Distance)}</span>
              </div>
            </>
          )}
        </div>

        {/* Sound gate: the browser blocks audio until the screen is tapped once, so until then the
            leaderboard stays hidden behind this. Never shown when the kiosk browser allows autoplay. */}
        {soundBlocked && (
          <button
            className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-6 bg-ink text-center"
            onClick={() => { setSoundBlocked(false); play(goodRun) }} // the tap unlocks audio; the sound confirms it
          >
            <HiSpeakerWave className="size-24 animate-pulse rounded-full border-4 border-cream p-4 text-cream" />
            <span className="text-[calc(var(--spacing)*7)] font-bold italic leading-none">TAP TO START</span>
            <span className="text-label text-cream">Tap anywhere on the screen once to turn on the leaderboard sound</span>
          </button>
        )}
      </Frame>
    </MotionConfig>
  )
}
