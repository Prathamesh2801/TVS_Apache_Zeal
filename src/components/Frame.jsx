import logo from '../assets/logo.png'
import regTop from '../assets/reg-top.jpg'
import regBottom from '../assets/reg-bottom.jpg'
import regLand from '../assets/reg-land.jpg'
import lbTop from '../assets/lb-top.jpg'
import lbBottom from '../assets/lb-bottom.jpg'
import hashtag from '../assets/hashtag.svg' // the client's #TU RACE LAGA lettering (vector, from the art)

// Layout rules live in `.frame` (index.css). In portrait, logo and paddings use vw so they stay
// locked to the full-width art bands (positions from the designs); in landscape they switch to the
// content unit. Hashtag widths (units) match the designs too.
const VARIANTS = {
  reg: {
    ratio: 0.6,
    art: { '--top': `url(${regTop})`, '--bottom': `url(${regBottom})`, '--land': `url(${regLand})` },
    cls: 'frame-reg pt-[17vw] pb-[29vw] portrait:h-dvh landscape:pt-6 landscape:pb-6',
    body: 'justify-center', // form sits in the middle of the space left
    // portrait: keeps the form below the rider photo (~58vw), shrinking first when a screen needs the
    // room (the fixed page height makes it the one thing that can give way)
    spacer: 'basis-[26vw] landscape:hidden',
    tag: 'w-50',
  },
  lb: {
    ratio: 0.5625,
    art: { '--top': `url(${lbTop})`, '--bottom': `url(${lbBottom})`, '--land': `url(${regLand})` },
    cls: 'frame-lb pt-[19vw] pb-[28vw] landscape:pt-6 landscape:pb-6',
    body: 'justify-center', // title + table centred between logo and hashtag
    tag: 'w-61',
  },
}

// Shared page shell: artwork, logo, hashtag. Pages render their own title + content.
export default function Frame({ variant, children }) {
  const v = VARIANTS[variant]
  return (
    <main className={`frame ${v.cls}`} style={{ '--ratio': v.ratio, ...v.art }}>
      <img className="w-[45vw] landscape:w-45" src={logo} alt="TVS Apache" />
      <div className={`flex min-h-0 w-full flex-1 flex-col items-center ${v.body}`}>
        {v.spacer && <i aria-hidden className={`shrink ${v.spacer}`} />}
        {children}
      </div>
      <img className={`mt-6 ${v.tag}`} src={hashtag} alt="#TuRaceLaga" />
    </main>
  )
}
