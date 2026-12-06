import { KIDS } from '../../shared/kids.ts'
import { createWorkshop } from '../../shared/reducer.ts'
import { COUNTDOWN_MS, flightMs } from '../../shared/rules.ts'
import type { Stop, Workshop } from '../../shared/types.ts'
import FlightOverlay from '../components/FlightOverlay.tsx'
import { AVATAR_IDS, Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { ICON_NAMES, Icon } from '../art/icons.tsx'
import { NightSky, Reindeer, SleighArt } from '../art/scene.tsx'
import { TOY_KINDS, Toy } from '../art/toys.tsx'

// Developer gallery of every drawing, used to check the art by eye. Not part of the game.
// Fonts, <ArtDefs/> and the print grain come from main.tsx and App.tsx.

const CSS = `
html,body{margin:0;background:${INK.paper}}
.lab{position:relative;min-height:100vh;box-sizing:border-box;padding:22px 40px 36px;background:${INK.paper};color:${INK.navy};font:500 15px/1.3 'Jost',sans-serif}
.lab *{box-sizing:border-box}
.lab-top{display:flex;align-items:flex-end;justify-content:space-between;gap:24px}
.lab h1{font:400 46px/1 'Bagel Fat One',sans-serif;margin:0}
.lab-top p{margin:6px 0 0;font-size:17px}
.lab-inks{display:flex;gap:8px}
.lab-inks i{width:44px;height:30px;border-radius:8px;box-shadow:0 0 0 2px ${INK.navy}}
.lab h2{font:400 25px/1 'Bagel Fat One',sans-serif;margin:20px 0 10px;display:flex;align-items:baseline;gap:12px}
.lab h2 small{font:500 15px/1 'Jost',sans-serif}
.lab-strip{display:flex;flex-wrap:wrap;gap:9px}
.lab-chip{width:84px;height:84px;border-radius:18px;background:${INK.white};display:grid;place-items:center;box-shadow:inset 0 0 0 3px ${INK.tint}}
.lab-chip.on{background:${INK.tint};box-shadow:4px 5px 0 ${INK.navy};transform:rotate(-1.5deg)}
.lab-toys{display:grid;grid-template-columns:repeat(7,1fr);gap:12px;margin-top:12px}
.lab-toy{border-radius:20px;background:${INK.white};box-shadow:inset 0 0 0 3px ${INK.tint};padding:12px 6px 12px;display:grid;justify-items:center;gap:4px}
.lab-toy.done{background:${INK.tint};box-shadow:none}
.lab b{font:600 16px/1.1 'Jost',sans-serif}
.lab-flags{display:grid;grid-template-columns:repeat(9,1fr);gap:14px 10px}
.lab-flag{display:grid;grid-template-columns:auto auto;justify-content:start;align-items:end;gap:8px 10px}
.lab-flag b{grid-column:1/-1;font-size:15px}
.lab-avs{display:grid;grid-template-columns:repeat(8,1fr);gap:10px}
.lab-av{display:grid;grid-template-columns:auto auto;justify-content:start;align-items:end;gap:6px 8px}
.lab-av b{grid-column:1/-1}
.lab-icons{display:flex;gap:10px;flex-wrap:wrap}
.lab-icon{width:82px;display:grid;justify-items:center;gap:6px}
.lab-icon i{width:56px;height:56px;border-radius:50%;background:${INK.blue};color:${INK.white};display:grid;place-items:center;box-shadow:3px 4px 0 ${INK.navy}}
.lab-icon:nth-child(3n+2) i{background:${INK.pink}}
.lab-icon:nth-child(3n) i{background:${INK.yellow};color:${INK.navy}}
.lab-icon.treat i{background:${INK.white};box-shadow:3px 4px 0 ${INK.tint}}
.lab-sleighs{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.lab-last{display:grid;grid-template-columns:1fr 320px;gap:14px;margin-top:16px}
.lab-last .col{display:grid;gap:14px}
.lab-panel>svg{align-self:center}
.lab-sleighs .lab-panel>svg{max-width:78%}
.lab-panel{border-radius:20px;background:${INK.blue};color:${INK.white};padding:12px 16px 10px;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;box-shadow:5px 6px 0 ${INK.navy}}
.lab-panel.paper{background:${INK.white};color:${INK.navy};box-shadow:5px 6px 0 ${INK.tint}}
.lab-sky{aspect-ratio:900/506;border-radius:20px;overflow:hidden;box-shadow:5px 6px 0 ${INK.navy}}
.lab-sky h3{position:absolute;left:30px;top:22px;margin:0;color:${INK.white};font:400 40px/1 'Bagel Fat One',sans-serif}
.lab-sky h3 span{display:block;font:600 18px/1 'Jost',sans-serif;margin-top:8px;color:${INK.yellow}}
.lab-team{position:absolute;left:5%;bottom:20px;width:86%;display:flex;align-items:flex-end}
.lab-team .sl{width:50%;margin-right:1%}
.lab-team .rd{margin-left:-6px;margin-bottom:6px}
`

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
const FLAG_LIST = [...KIDS.map((k) => k.country), 'home']

/**
 * `/lab?flight=4500&stops=MX,JP,home&home=50,20`: the flight overlay frozen `flight` ms after take-off
 * (negative is the countdown), for checking the picture at one exact instant. `home=none` has no home spot.
 */
function FlightLab({ query }: { query: URLSearchParams }) {
  const at = Number(query.get('flight')) || 0
  const stops = (query.get('stops') ?? 'MX,JP,home').split(',').filter(Boolean) as Stop[]
  const [lat, lon] = (query.get('home') ?? '50,20').split(',').map(Number)
  const w: Workshop = createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null, now: 0 })
  w.people = [{ id: 'p_ania01', name: 'Ania', avatar: 'fox' }, { id: 'p_tomek1', name: 'Tomek', avatar: 'penguin' }]
  const from = [...stops.filter((s) => s !== 'home').map((c) => ({ kind: 'kid' as const, kidId: KIDS.find((k) => k.country === c)?.id ?? '' })), ...w.people.map((p) => ({ kind: 'person' as const, personId: p.id }))]
  w.letters = from.map((f, i) => ({ id: `L${i + 1}`, from: f, items: [{ toy: 'car', packed: true, surprise: false }], status: 'in_sleigh', elfDeviceId: null, createdAt: 0, round: 1, reindeer: 1, thanks: null }))
  const flight = { round: 1, startsAt: COUNTDOWN_MS, endsAt: COUNTDOWN_MS + flightMs(stops.length), stops }
  w.flight = flight
  return <FlightOverlay flight={flight} workshop={w} serverNow={() => COUNTDOWN_MS + at} />
}

export default function Lab() {
  const query = new URLSearchParams(location.search)
  if (query.has('flight')) return <FlightLab query={query} />
  return (
    <div className="lab">
      <style>{CSS}</style>

      <div className="lab-top">
        <div>
          <h1>Art lab</h1>
          <p>Every drawing in Santa&apos;s Workshop, printed in three inks.</p>
        </div>
        <div className="lab-inks">
          {Object.entries(INK).map(([name, hex]) => (
            <i key={name} title={name} style={{ background: hex }} />
          ))}
        </div>
      </div>

      <h2>
        Toys <small>64 px, then 120 px</small>
      </h2>
      <div className="lab-strip">
        {TOY_KINDS.map((id, i) => (
          <div key={id} className={i === 1 || i === 8 ? 'lab-chip on' : 'lab-chip'}>
            <Toy id={id} size={64} />
          </div>
        ))}
      </div>
      <div className="lab-toys">
        {TOY_KINDS.map((id, i) => (
          <div key={id} className={i === 3 || i === 9 ? 'lab-toy done' : 'lab-toy'}>
            <Toy id={id} size={120} />
            <b>{id}</b>
          </div>
        ))}
      </div>

      <h2>
        Flags <small>64 px and 48 px</small>
      </h2>
      <div className="lab-flags">
        {FLAG_LIST.map((c) => (
          <div key={c} className="lab-flag">
            <Flag country={c} width={64} />
            <Flag country={c} width={48} />
            <b>{c === 'home' ? 'At home' : regionNames.of(c)}</b>
          </div>
        ))}
      </div>

      <h2>
        Avatars <small>88 px and 48 px</small>
      </h2>
      <div className="lab-avs">
        {AVATAR_IDS.map((id) => (
          <div key={id} className="lab-av">
            <Avatar id={id} size={88} />
            <Avatar id={id} size={48} />
            <b>{id}</b>
          </div>
        ))}
      </div>

      <h2>Icons</h2>
      <div className="lab-icons">
        {ICON_NAMES.map((name) => (
          <div key={name} className={name === 'cookie' || name === 'carrot' ? 'lab-icon treat' : 'lab-icon'}>
            <i>
              <Icon name={name} size={name === 'cookie' || name === 'carrot' ? 38 : 28} />
            </i>
            <b>{name}</b>
          </div>
        ))}
      </div>

      <h2>
        Sleigh, reindeer and night sky <small>the scene carries 7 of 9 gifts</small>
      </h2>
      <div className="lab-sleighs">
        {[0, 2, 4].map((n) => (
          <div key={n} className="lab-panel">
            <SleighArt gifts={n} capacity={4} />
            <b>{n} of 4 in the sleigh</b>
          </div>
        ))}
      </div>

      <div className="lab-last">
      <div className="lab-sky">
        <NightSky>
          <h3>
            North Pole<span>3 letters tonight</span>
          </h3>
          <div className="lab-team">
            <div className="sl">
              <SleighArt gifts={7} capacity={9} />
            </div>
            <div className="rd">
              <Reindeer size={150} />
            </div>
            <div className="rd">
              <Reindeer size={150} />
            </div>
          </div>
        </NightSky>
      </div>
        <div className="col">
          <div className="lab-panel">
            <Reindeer size={170} />
            <b>Reindeer on the night sky</b>
          </div>
          <div className="lab-panel paper">
            <Reindeer size={170} />
            <b>Reindeer on paper</b>
          </div>
        </div>
      </div>

    </div>
  )
}
