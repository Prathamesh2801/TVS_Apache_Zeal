import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, animate as animateValue, motion, useAnimate } from 'framer-motion'
import { HiSpeakerWave } from 'react-icons/hi2'
import { getLeaderboard } from '../services/api'
import { newEntrants } from '../utils/newEntrants'
import Frame from '../components/Frame'
import newLeaderSound from '../assets/sounds/J_new-leader.mp3'

const TOP = 5 // shown top; the backend appends the latest finisher with their real rank when they place lower
const POLL_MS = 3000
const COLS = ['Rank', 'Name', 'Laps', 'Speed', 'Distance']
const DIVIDERS = [3.7, 13.9, 48.3, 63.9, 79.4, 94.9] // column edges (% of width) from the design
const fmt = (v) => +Number(v).toFixed(1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sound = new Audio(newLeaderSound)

// Vertical layout of the table in --spacing units; must match the classes below (header h-6.5 + mb-3,
// rows h-6.5). The rows always fill ROWS_U: 5 rows spread out, and when the latest finisher is appended
// below the top 5 the 6 rows close up (equal gaps either way). The "•••" marker sits in the row gap.
const HEADER_U = 9.5
const ROW_H = 6.5
const ROWS_U = 54 // = 6 x (6.5 row + 2.5 gap); 5 rows get 4.3 gaps
const pitch = (n) => ROWS_U / Math.max(n, TOP) // row + gap for n rows shown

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
// every ~0.25s, so the roll must finish well within a step.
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

export default function LeaderboardPage() {
  const [rows, setRows] = useState(null)
  const [fresh, setFresh] = useState(() => new Set()) // ids that arrived at the latest update
  const [landedId, setLandedId] = useState(null) // the introduced rider: their real row appears in place, no slide-in
  const [intro, setIntro] = useState(null) // { star, data, added, from } while the entrance sequence runs
  const [spread, setSpread] = useState(TOP) // rows the gaps are sized for (see pitch)
  const [shownRank, setShownRank] = useState(1) // the flying card's counter
  const [counting, setCounting] = useState(false) // fast count past the gap: plain number, no roll
  const [soundBlocked, setSoundBlocked] = useState(false)
  const prevIds = useRef(null) // ids shown at the last update; null until the first load
  const settled = useRef(false) // false during the first render with data: no animations then
  const busy = useRef(false) // an entrance is running; polls wait in `queued`
  const queued = useRef(null)
  const unitRef = useRef(null) // 100 --spacing units tall: measures 1 unit in px
  const [scope, animate] = useAnimate()

  function chime() {
    sound.currentTime = 0
    sound.play().catch(() => setSoundBlocked(true))
  }

  function commit(data, added, landed = null) {
    setFresh(new Set(added.map((r) => r.id)))
    setLandedId(landed)
    setSpread(data.length)
    setRows(data)
  }

  // Apply one leaderboard update. The latest finisher gets the full entrance; the sound plays
  // only when someone new makes the top 5.
  function process(data) {
    const added = newEntrants(prevIds.current, data)
    prevIds.current = new Set(data.map((r) => r.id))
    if (added.some((r) => r.Rank <= TOP)) chime()
    const star = added.find((r) => r.Is_Latest)
    if (star) {
      busy.current = true
      // the rows close up now if the new rider adds a 6th row, so their slot is free when they land
      setSpread(Math.max(rows?.length ?? 0, data.length))
      setIntro({ star, data, added, from: rows?.length ?? 0 })
    } else {
      commit(data, added)
    }
  }
  const processRef = useRef(process)
  processRef.current = process

  // Browsers block audio until the page gets a tap (unless the kiosk browser allows autoplay).
  // A silent test play finds out up front, so the operator can unlock it before the first finisher.
  useEffect(() => {
    sound.volume = 0
    sound
      .play()
      .then(() => sound.pause(), () => setSoundBlocked(true))
      .finally(() => { sound.volume = 1; sound.currentTime = 0 })
  }, [])

  useEffect(() => {
    // A failed poll keeps the last good table on screen; a poll during an entrance waits for it.
    const load = () =>
      getLeaderboard(TOP).then((data) => {
        if (busy.current) queued.current = data
        else processRef.current(data)
      }, console.error)
    load()
    const t = setInterval(load, POLL_MS)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (rows) settled.current = true
  }, [rows])

  // fit after every render that can change cell text (rows, the flying card) and on resize/rotate
  useLayoutEffect(() => fitCells(scope.current), [rows, intro, scope])
  useEffect(() => {
    const onResize = () => fitCells(scope.current)
    addEventListener('resize', onResize)
    return () => removeEventListener('resize', onResize)
  }, [scope])

  // The entrance: big spotlight -> shrinks into the rank 1 slot -> steps down 1, 2, 3… to the real
  // rank (past the "•••" if they're below the shown top) -> the table updates underneath -> hand-off.
  useEffect(() => {
    if (!intro) return
    const { star, data, added, from } = intro
    const unit = unitRef.current.offsetHeight / 100
    const shown = pitch(Math.max(from, data.length)) // spacing while descending (see setSpread)
    const slot = (i, p = shown) => (HEADER_U + p * i) * unit
    const idx = data.findIndex((r) => r.id === star.id)
    const gap = idx > 0 && star.Rank > data[idx - 1].Rank + 1
    const finalY = slot(idx, pitch(data.length)) // where the real row will be after commit
    const lastTopIdx = gap ? idx - 1 : idx // below the top: step through the shown top first

    ;(async () => {
      setShownRank(1)
      setCounting(false)
      await Promise.all([
        animate('.lb-dim', { opacity: 1 }, { duration: 0.3 }),
        animate('.lb-spot', { opacity: [0, 1], scale: [0.5, 1] }, { type: 'spring', stiffness: 220, damping: 16 }),
      ])
      await sleep(800) // hold the spotlight

      // shrink the spotlight into the rank 1 slot
      animate('.lb-spot', { opacity: 0, scale: 0.3 }, { duration: 0.35, ease: 'easeIn' })
      animate('.lb-dim', { opacity: 0 }, { duration: 0.35 })
      await animate('.lb-fly', { opacity: [0, 1], scale: [1.25, 1], y: slot(0) }, { duration: 0.35, ease: 'easeOut' })

      // step down one rank at a time
      for (let i = 1; i <= lastTopIdx; i++) {
        setShownRank(i + 1)
        await animate('.lb-fly', { y: i === idx ? finalY : slot(i) }, { duration: 0.24, ease: 'easeInOut' })
      }
      if (gap) {
        // past the gap to the real rank, the counter running fast
        setCounting(true)
        const counter = animateValue(data[idx - 1].Rank + 1, star.Rank, { duration: 0.55, onUpdate: (v) => setShownRank(Math.round(v)) })
        await animate('.lb-fly', { y: finalY }, { duration: 0.55, ease: 'easeInOut' })
        await counter
      }

      commit(data, added, star.id) // the rows underneath make room, the pushed-out row leaves
      await sleep(500)
      setIntro(null) // the real row now sits exactly under the card
      busy.current = false
      if (queued.current) {
        const next = queued.current
        queued.current = null
        processRef.current(next)
      }
    })()
  }, [intro, animate])

  // Flat list of keyed motion children so AnimatePresence can animate every enter/exit,
  // including the gap marker before a latest finisher appended below the top.
  const gapU = pitch(spread) - ROW_H
  const items = []
  rows?.forEach((r, i) => {
    if (i > 0 && r.Rank > rows[i - 1].Rank + 1) {
      items.push(
        <motion.p
          key="gap"
          layout
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={spring}
          className="relative h-0"
          aria-hidden
        >
          {/* centred in the row gap above the appended row */}
          <span className="absolute inset-x-0 -translate-y-1/2 text-center text-label leading-none text-cream" style={{ top: `calc(var(--spacing) * ${-gapU / 2})` }}>
            •••
          </span>
        </motion.p>,
      )
    }
    const isNew = fresh.has(r.id)
    const landed = r.id === landedId
    items.push(
      <motion.div
        key={r.id}
        layout // everyone else glides to their new position
        initial={landed ? false : { opacity: 0, x: '-25%', scale: 0.96 }} // non-introduced newcomers slide in
        animate={{ opacity: 1, x: 0, scale: 1 }}
        exit={{ opacity: 0, x: '25%', transition: { duration: 0.35 } }} // pushed out of the top / old latest row
        transition={{ ...spring, delay: isNew && !landed ? 0.15 : 0 }}
        className={`relative ${row} row-gradient h-6.5 overflow-hidden text-row ${r.Is_Latest ? latestRow : ''}`}
        style={{ marginBottom: `calc(var(--spacing) * ${gapU})` }}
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
            transition={{ duration: 1.1, delay: landed ? 0.1 : 0.45, ease: 'easeInOut' }}
          />
        )}
        <RankCell rank={r.Rank} roll={settled.current} />
        <span role="cell" className={nameCell}>{r.Name}</span>
        <span role="cell">{fmt(r.Total_Laps)}</span>
        <span role="cell">{fmt(r.Average_Speed)}</span>
        <span role="cell">{fmt(r.Total_Distance)}</span>
      </motion.div>,
    )
  })

  const star = intro?.star

  return (
    <MotionConfig reducedMotion="user">
      <Frame variant="lb">
        <motion.h1 layout="position" transition={spring} className="title-rule mt-6 mb-6 px-1 py-1.5 text-[calc(var(--spacing)*8.5)] font-bold italic leading-none">
          LEADERBOARD
        </motion.h1>

        {/* layout="position": title + table glide to stay centred when the appended row comes or goes */}
        <motion.div ref={scope} layout="position" transition={spring} className="lb-table relative w-[96%] pb-6" role="table" aria-label="Leaderboard">
          <i ref={unitRef} aria-hidden className="pointer-events-none invisible absolute h-[calc(var(--spacing)*100)] w-0" />
          {DIVIDERS.map((x) => (
            <i key={x} className="divider-fade absolute -top-1 bottom-0 w-0.5" style={{ left: `${x}%` }} />
          ))}

          <div className={`relative ${row} mb-3 h-6.5 border-y-2 border-[#bbb] bg-brand text-rowhead`} role="row" data-fit>
            {COLS.map((c) => <span key={c} role="columnheader">{c}</span>)}
          </div>

          {/* initial={false}: no entry animation on first load. popLayout: leaving rows animate out
              while the rest reflow immediately. */}
          <AnimatePresence initial={false} mode="popLayout">
            {items}
          </AnimatePresence>

          {rows?.length === 0 && !star && <p className="relative mt-6 text-center text-label text-cream">No riders yet. Be the first!</p>}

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
        </motion.div>

        {soundBlocked && (
          <button
            className="fixed bottom-4 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-2 rounded-full border-2 border-white bg-brand px-4 py-1.5 text-head"
            onClick={() => { setSoundBlocked(false); chime() }} // the tap unlocks audio; the chime confirms it
          >
            <HiSpeakerWave /> Tap to enable sound
          </button>
        )}
      </Frame>
    </MotionConfig>
  )
}
