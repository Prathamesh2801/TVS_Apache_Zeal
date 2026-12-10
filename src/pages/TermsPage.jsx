import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Document, Page, pdfjs } from 'react-pdf'
import { HiArrowLeft } from 'react-icons/hi2'
import { TERMS } from '../services/terms'

// react-pdf: the worker must be set in the module that renders <Document>. Bundled, so no CDN needed.
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

const MAX_W = 1000 // px; pages fill the screen width up to this

// T&C reader (#/terms), opened from the registration form. Tablets often can't show a PDF inline,
// so pdf.js draws each page at the screen's width; the rider scrolls, then BACK returns to the
// form (what they typed is kept, see `draft`).
// The page scrolls inside its own box with the scrollbar's room always reserved: otherwise the
// scrollbar appearing (once the pages make it tall) narrows the page, and every page redraws (flicker).
export default function TermsPage() {
  const navigate = useNavigate()
  const box = useRef(null)
  const [width, setWidth] = useState(0)
  const [pages, setPages] = useState(0)

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.min(MAX_W, Math.floor(e.contentRect.width))))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])

  // Back to the form we came from; opened directly (no history), go to the form instead.
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true }))

  const note = 'py-10 text-center text-lg text-cream'
  return (
    <main className="fixed inset-0 overflow-y-auto bg-ink font-gilroy [scrollbar-gutter:stable]">
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b-2 border-brand bg-ink/95 px-4 py-3">
        <button
          className="flex shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-white bg-brand px-5 py-2 text-lg"
          onClick={back}
        >
          <HiArrowLeft /> BACK
        </button>
        <h1 className="min-w-0 text-xl leading-tight">{TERMS.LINK_TEXT}</h1>
      </header>

      <div ref={box} className="mx-auto flex max-w-[1000px] flex-col items-center gap-3 px-2 py-3">
        {width > 0 && (
          <Document
            file={TERMS.PDF}
            onLoadSuccess={(pdf) => setPages(pdf.numPages)}
            loading={<p className={note}>Loading…</p>}
            error={<p className={note}>Couldn't open the document.</p>}
            className="flex flex-col items-center gap-3"
          >
            {Array.from({ length: pages }, (_, i) => (
              <Page
                key={i}
                pageNumber={i + 1}
                width={width}
                renderTextLayer={false}
                renderAnnotationLayer={false}
                className="bg-white shadow-lg"
                loading={<div className="bg-white" style={{ width, height: width * 1.414 }} />}
              />
            ))}
          </Document>
        )}
        {pages > 1 && (
          <button className="my-4 cursor-pointer rounded-full border-2 border-white bg-brand px-6 py-2 text-lg" onClick={back}>
            BACK TO REGISTRATION
          </button>
        )}
      </div>
    </main>
  )
}
