import logo from '../assets/logo.png'
import regTop from '../assets/reg-top.jpg'
import regBottom from '../assets/reg-bottom.jpg'
import regLand from '../assets/reg-land.jpg'
import lbTop from '../assets/lb-top.jpg'
import lbBottom from '../assets/lb-bottom.jpg'

// Layout rules live in `.frame` (index.css). In portrait, logo and paddings use vw so they stay
// locked to the full-width art bands; in landscape they switch to the content unit.
const VARIANTS = {
  reg: {
    ratio: 0.6,
    art: { '--top': `url(${regTop})`, '--bottom': `url(${regBottom})`, '--land': `url(${regLand})` },
    cls: 'frame-reg pt-[20vw] pb-[34vw] landscape:pt-6 landscape:pb-6',
    body: 'justify-center', // form sits in the middle of whatever space is left
  },
  lb: {
    ratio: 0.5625,
    art: { '--top': `url(${lbTop})`, '--bottom': `url(${lbBottom})`, '--land': `url(${regLand})` },
    cls: 'frame-lb pt-[17vw] pb-[32vw] landscape:pt-6 landscape:pb-6',
    body: 'justify-center', // title + table centred between logo and hashtag
  },
}

// Shared page shell: artwork, logo, hashtag. Pages render their own title + content.
export default function Frame({ variant, children }) {
  const v = VARIANTS[variant]
  return (
    <main className={`frame ${v.cls}`} style={{ '--ratio': v.ratio, ...v.art }}>
      <img className="w-[43vw] landscape:w-43" src={logo} alt="TVS Apache" />
      <div className={`flex w-full flex-1 flex-col items-center ${v.body}`}>{children}</div>
      <p className="mt-6 text-tag font-bold italic">
        #Tu<span className="text-brand">Race</span>Laga
      </p>
    </main>
  )
}
