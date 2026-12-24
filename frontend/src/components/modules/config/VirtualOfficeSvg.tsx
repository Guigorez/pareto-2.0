'use client'

import { cn } from '@/lib/utils'
import mobile from './admin-mobile.module.css'

export interface VirtualOfficeMember {
  id: string
  name: string
  avatarUrl?: string | null
  online?: boolean
  role?: string | null
}

type Point = [number, number, number]
type Palette = [string, string, string]

/**
 * Ilustração isométrica extraída de `prototipos/pareto-desktop/administracao/escritorio.js`.
 * O modelo é estático; as cores que mudam entre tema claro e escuro usam variáveis
 * CSS definidas no contêiner para evitar divergência de hidratação.
 */
function buildOfficeModel() {
  const project = (x: number, y: number, z: number) =>
    [300 + x - y, 96 + (x + y) * 0.385 - z].map((n) => Math.round(n * 10) / 10).join(' ')
  const polygon = (c: string, ...points: Point[]) =>
    `<path d="M${points.map((a) => project(...a)).join('L')}Z" fill="${c}"/>`
  const line = (a: Point, b: Point, c: string, w = 1) =>
    `<path d="M${project(...a)}L${project(...b)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`
  const rep = (n: number, f: (i: number) => string) =>
    Array.from({ length: n }, (_, i) => f(i)).join('')

  function block(x: number, y: number, z: number, w: number, d: number, h: number, pal: Palette) {
    const [a, b, c] = pal
    const X = x + w
    const Y = y + d
    const Z = z + h
    return (
      polygon(b, [x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]) +
      polygon(c, [X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]) +
      polygon(a, [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z])
    )
  }

  const cream: Palette = ['#fff7db', '#e1b897', '#bf8c77']
  const wood: Palette = ['#f3bf89', '#b87054', '#864c48']
  const ink: Palette = ['#645777', '#483e61', '#322b4b']
  const white: Palette = ['#fffdf6', '#e6e3ec', '#a69dbc']
  const leaf: Palette = ['#7ab49c', '#429684', '#297574']
  const ember: Palette = ['#ffbd91', '#ed886d', '#c35758']
  const honey: Palette = ['#ffdc84', '#efa347', '#c37b48']
  const base: Palette = ['var(--office-base-1)', 'var(--office-base-2)', 'var(--office-base-3)']
  const carpet: Palette = ['var(--office-carpet-1)', 'var(--office-carpet-2)', 'var(--office-carpet-3)']
  const floorLine = 'var(--office-floor-line)'

  const shade = (x: number, y: number, w: number, d: number, z = 1) =>
    polygon('#48335722', [x, y, z], [x + w, y, z], [x + w + 3, y + d, z], [x - 3, y + d, z])

  function plant(x: number, y: number, z: number, k: number) {
    const [px, py] = project(x, y, z).split(' ').map(Number)
    const swayDelay = (-((Math.abs(x * 7 + y * 3 + z) % 52) / 10)).toFixed(2)
    return `<g class="office-plant-sway" style="transform-origin:${px}px ${py}px;animation-delay:${swayDelay}s"><g transform="translate(${px} ${py}) scale(${k})">
      <ellipse cx="-1" cy="1" rx="18" ry="6.5" fill="#41284428"/>
      <path d="M-12-20L-9 0Q0 6 9 0L12-20Z" fill="#e19368"/><path d="M3-17L1 3L9 0L12-20Z" fill="#b76657"/>
      <ellipse cy="-20" rx="12" ry="4.6" fill="#9e5551"/>
      ${[-65, -42, -20, 7, 32, 56, 72].map((angle, i) => `<g transform="translate(0 -19) rotate(${angle}) scale(${i % 2 ? 0.83 : 1})">
        <path d="M0 1Q-15 -22 0 -39Q15 -24 0 1" fill="${['#419876', '#266e70', '#52a88a', '#347d70'][i % 4]}"/>
        <path d="M0 1L0 -30" stroke="#b5d681" stroke-width="1.2"/></g>`).join('')}</g></g>`
  }

  const floor =
    block(0, 0, -15, 350, 280, 13, ink) +
    block(0, 0, -3, 350, 280, 4, base) +
    rep(17, (i) =>
      line([10 + i * 20, 2, 1], [10 + i * 20, 279, 1], floorLine, 1.1) +
      rep(3, (j) =>
        line(
          [10 + i * 20, 20 + 94 * j + 23 * (i % 3), 1],
          [Math.min(350, 30 + i * 20), 20 + 94 * j + 23 * (i % 3), 1],
          floorLine,
          0.8,
        ),
      ),
    )
  const wall =
    block(0, 0, 1, 350, 7, 85, white) +
    block(0, 0, 1, 7, 280, 85, ['var(--office-lilac-1)', 'var(--office-lilac-2)', 'var(--office-lilac-3)']) +
    block(1, 2, 83, 349, 8, 4, ink) +
    block(-1, 1, 83, 9, 279, 4, ink) +
    `<g transform="matrix(-1 .385 0 1 307 22)">
      <rect x="8" y="0" width="255" height="61" fill="url(#glass-office)"/>
      <path d="M8 43L21 34L37 35L65 19L92 42L108 34L127 42L146 34L166 39L192 22L202 26L220 16L244 37L263 40V59H8Z" fill="#6b548c" opacity=".55"/>
      <path d="M8 54L40 39L58 46L87 34L113 55L142 43L168 49L187 41L210 52L247 29L263 33V62H8Z" fill="#473f6a" opacity=".8"/>
      <circle class="office-sun-disc" cx="113" cy="25" r="12" fill="#fff8ce"/>
      ${rep(7, (i) => `<rect x="${9 + i * 36}" width="36" height="61" fill="none" stroke="#483e64" stroke-width="3.3"/><path class="office-glass-glint" style="animation-delay:${(i * 0.65).toFixed(2)}s" d="M${12 + i * 36} 28l29-20v8l-29 20" fill="#ffffff30"/>`)}
      <path d="M9 13H261" stroke="#514367" stroke-width="2.3"/></g>` +
    block(7, 8, 17, 8, 256, 4, cream) +
    block(7, 6, 1, 342, 5, 6, wood) +
    `<g transform="matrix(1 .385 0 1 290 92)">
      <rect x="125" y="-71" width="74" height="42" rx="2" fill="#825779"/><rect x="128" y="-68" width="68" height="36" fill="#f8f6fa"/>
      ${rep(4, (i) => rep(2, (j) => `<rect x="${134 + 15 * i}" y="${-62 + 13 * j}" width="10" height="9" fill="${['#ffb48b', '#f6cf60', '#92c8c0', '#c1a7f3'][(i + j) % 4]}"/>`))}
      <rect x="244" y="-70" width="35" height="48" fill="#604e72"/><rect x="247" y="-67" width="29" height="42" fill="#ac97e5"/>
      <circle cx="262" cy="-54" r="8" fill="#ffde86"/><path d="M247-38l9-11 8 9 7-6 5 6v15h-29Z" fill="#534278"/>
      <circle cx="307" cy="-47" r="13" fill="#473852"/><circle cx="307" cy="-47" r="11" fill="#fff3d8"/><path d="M307-56V-47L313-44" stroke="#473852" stroke-width="2" fill="none"/>
    </g>` +
    `<g class="office-sunlight dark:hidden">${rep(5, (i) =>
      polygon('#fff7bb47', [15, 42 + i * 38, 2], [15, 72 + i * 38, 2], [147, 117 + i * 38, 2], [147, 86 + i * 38, 2]),
    )}</g>`

  function desk(x: number, y: number, pal: Palette) {
    return (
      shade(x + 3, y + 3, 61, 51) +
      block(x, y, 2, 11, 31, 23, white) +
      block(x + 52, y, 2, 5, 31, 23, ink) +
      block(x - 3, y - 3, 25, 66, 38, 4, cream) +
      block(x + 19, y + 4, 29, 15, 8, 2, ink) +
      block(x + 25, y + 5, 30, 4, 2, 9, ink) +
      block(x + 11, y + 4, 36, 33, 3, 20, ink) +
      block(x + 13, y + 7, 38, 29, 0.35, 16, pal) +
      line([x + 16, y + 7.7, 50], [x + 28, y + 7.7, 50], '#fff5de', 2) +
      line([x + 16, y + 7.7, 46], [x + 34, y + 7.7, 46], '#fff5de', 1.3) +
      block(x + 15, y + 18, 29, 23, 8, 1.2, white) +
      block(x + 42, y + 18, 29, 5, 7, 1.2, ink) +
      block(x + 51, y + 7, 29, 5, 6, 7, pal) +
      plant(x + 3, y + 7, 29, 0.28) +
      block(x + 14, y + 32, 1, 23, 3, 2, ink) +
      block(x + 24, y + 27, 1, 3, 20, 2, ink) +
      block(x + 23, y + 33, 3, 5, 6, 10, ink) +
      block(x + 13, y + 27, 13, 25, 21, 5, pal) +
      block(x + 13, y + 44, 15, 25, 5, 22, pal) +
      block(x + 15, y + 49, 21, 21, 1, 11, pal)
    )
  }

  const shelf =
    block(15, 14, 1, 89, 25, 38, wood) +
    block(17, 40, 3, 85, 1, 32, ink) +
    rep(2, (j) =>
      rep(10, (i) =>
        block(21 + 8 * i, 41, 5 + j * 15, 6, 1, 8 + ((i * 13 + j * 5) % 6), [cream, ['var(--office-lilac-1)', 'var(--office-lilac-2)', 'var(--office-lilac-3)'], leaf, ember, honey][(i + 2 * j) % 5] as Palette),
      ),
    ) +
    block(14, 14, 39, 91, 29, 3, cream) +
    plant(36, 23, 42, 0.58) +
    block(59, 22, 42, 26, 11, 6, ember) +
    block(61, 23, 48, 25, 11, 4, white)
  const sofa =
    shade(226, 16, 98, 45) +
    block(231, 18, 1, 86, 39, 11, ink) +
    block(228, 16, 10, 92, 10, 27, leaf) +
    block(228, 23, 9, 8, 35, 18, leaf) +
    rep(2, (i) => block(236 + 38 * i, 26, 10, 37, 31, 9, leaf)) +
    block(312, 22, 9, 8, 36, 17, leaf) +
    block(240, 27, 19, 12, 8, 15, honey) +
    block(295, 27, 19, 13, 8, 15, cream) +
    plant(334, 25, 1, 0.87) +
    block(250, 67, 1, 40, 18, 11, wood) +
    block(247, 65, 12, 46, 23, 4, cream) +
    block(267, 70, 16, 15, 12, 3, ['var(--office-lilac-1)', 'var(--office-lilac-2)', 'var(--office-lilac-3)'])
  const rug =
    block(139, 132, 2, 161, 106, 1, carpet) +
    rep(2, (k) => line([146, 138 + k * 93, 3], [293, 138 + k * 93, 3], '#ece1fb', 2))

  return (
    `<defs><linearGradient id="glass-office" x2="0" y2="1"><stop stop-color="var(--office-glass-1)"/><stop offset="1" stop-color="var(--office-glass-2)"/></linearGradient></defs>` +
    floor + wall + shelf + sofa + rug +
    plant(24, 77, 1, 0.97) + desk(124, 55, ember) + desk(199, 53, ['var(--office-lilac-1)', 'var(--office-lilac-2)', 'var(--office-lilac-3)']) +
    desk(41, 107, leaf) + plant(104, 122, 1, 0.79) +
    desk(278, 109, honey) + plant(324, 111, 1, 1.1) +
    desk(41, 207, honey) + desk(147, 175, ['var(--office-lilac-1)', 'var(--office-lilac-2)', 'var(--office-lilac-3)']) + desk(224, 177, ember) +
    plant(31, 251, 1, 1.07) + plant(127, 248, 1, 0.8) +
    block(300, 198, 1, 32, 70, 23, wood) + block(297, 196, 24, 38, 74, 4, cream) +
    plant(315, 214, 28, 0.56) + block(309, 231, 28, 18, 12, 4, leaf) + block(307, 231, 32, 17, 12, 3, white) +
    block(311, 252, 28, 9, 8, 8, ember) +
    `<g class="office-motes" pointer-events="none">${rep(14, (i) => {
      const mx = 34 + ((i * 149) % 600)
      const my = 54 + ((i * 97) % 276)
      const radius = i % 4 === 0 ? 1.6 : 1
      const delay = ((i * 1.7) % 7).toFixed(1)
      const duration = (7 + (i % 5) * 1.4).toFixed(1)
      return `<circle class="office-mote" cx="${mx}" cy="${my}" r="${radius}" fill="#fff4d8" style="animation-delay:${delay}s;animation-duration:${duration}s"/>`
    })}</g>`
  )
}

/**
 * Movimento orgânico da ilustração: plantas balançam, a luz do sol e os reflexos
 * do vidro respiram, e partículas de poeira flutuam. Tudo confinado a
 * `prefers-reduced-motion: no-preference` para permanecer estático quando o
 * usuário pede menos movimento.
 */
const OFFICE_MOTION_CSS = `
  .office-plant-sway,
  .office-sunlight,
  .office-glass-glint,
  .office-sun-disc {
    transform-box: view-box;
  }
  .office-motes {
    display: none;
  }
  .office-mote {
    opacity: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .office-motes {
      display: inline;
    }
    .office-mote {
      animation: office-mote-float 8s cubic-bezier(0.37, 0, 0.63, 1) infinite;
    }
    .office-plant-sway {
      animation: office-plant-sway 6.8s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
    }
    .office-sunlight {
      animation: office-sunlight-drift 13s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
    }
    .office-glass-glint {
      animation: office-glass-glint 9s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
    }
    .office-sun-disc {
      animation: office-sun-disc 7.5s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
    }
  }
  @keyframes office-mote-float {
    0% {
      opacity: 0;
      transform: translate3d(0, 6px, 0);
    }
    45% {
      opacity: 0.55;
    }
    100% {
      opacity: 0;
      transform: translate3d(4px, -8px, 0);
    }
  }
  @keyframes office-plant-sway {
    from {
      transform: rotate(-1.4deg);
    }
    to {
      transform: rotate(1.6deg);
    }
  }
  @keyframes office-sunlight-drift {
    from {
      opacity: 0.72;
      transform: translateX(-5px);
    }
    to {
      opacity: 1;
      transform: translateX(5px);
    }
  }
  @keyframes office-glass-glint {
    from {
      opacity: 0.25;
    }
    to {
      opacity: 0.85;
    }
  }
  @keyframes office-sun-disc {
    from {
      opacity: 0.78;
    }
    to {
      opacity: 1;
    }
  }
`

const OFFICE_MODEL_SVG = buildOfficeModel()

/** Coordenadas (no viewBox 670×366) das sete mesas do protótipo + posições extras para equipes maiores. */
const SEAT_POSITIONS: Array<[number, number]> = [
  [235, 108],
  [366, 110],
  [505, 151],
  [121, 166],
  [250, 199],
  [366, 235],
  [493, 228],
  [170, 120],
  [318, 150],
  [446, 184],
  [588, 258],
  [176, 255],
  [320, 262],
  [462, 255],
]

function displayInitials(name: string | null | undefined) {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

function firstNameOf(name: string | null | undefined) {
  return (name || '?').trim().split(/\s+/)[0] || '?'
}

const LIGHT_CSS_VARS =
  '[--office-base-1:#f2d9bd] [--office-base-2:#b69889] [--office-base-3:#856d7a] ' +
  '[--office-floor-line:#e6bd97] [--office-glass-1:#a594e1] [--office-glass-2:#ffbe8e] ' +
  '[--office-lilac-1:#c5b0ef] [--office-lilac-2:#a18bd7] [--office-lilac-3:#7663ac] ' +
  '[--office-carpet-1:#c5b0ef] [--office-carpet-2:#a18bd7] [--office-carpet-3:#7663ac]'

const DARK_CSS_VARS =
  'dark:[--office-base-1:#51496b] dark:[--office-base-2:#463c60] dark:[--office-base-3:#302940] ' +
  'dark:[--office-floor-line:#352f4e] dark:[--office-glass-1:#232045] dark:[--office-glass-2:#7b5990] ' +
  'dark:[--office-lilac-1:#c5b0ef] dark:[--office-lilac-2:#a18bd7] dark:[--office-lilac-3:#7663ac] ' +
  'dark:[--office-carpet-1:#645777] dark:[--office-carpet-2:#483e61] dark:[--office-carpet-3:#322b4b]'

export function VirtualOfficeSvg({
  members,
  selectedMemberId,
  onSelectMember,
  className,
}: {
  members: VirtualOfficeMember[]
  selectedMemberId?: string
  onSelectMember: (memberId: string) => void
  className?: string
}) {
  const seatedMembers = members.slice(0, SEAT_POSITIONS.length)
  const overflowMembers = members.slice(SEAT_POSITIONS.length)

  return (
    <div
      className={cn(
        'relative isolate grid min-h-[278px] place-items-center overflow-hidden rounded-[17px] border border-[var(--aurora-line)] p-1.5 sm:min-h-[316px] sm:p-2.5',
        'bg-[linear-gradient(140deg,#fcf5eb,#f6effa_68%,#ece8fb)] dark:bg-[linear-gradient(130deg,#373149,#27253a)]',
        LIGHT_CSS_VARS,
        DARK_CSS_VARS,
        mobile.officeCard,
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle,#9d80ac40_0.9px,transparent_1.1px)_center/14px_14px] [mask-image:linear-gradient(145deg,transparent,#000_27%,#000_76%,transparent)]"
      />
      <div className={cn('relative aspect-[670/366] w-[min(100%,695px)] [container-type:inline-size]', mobile.officeScene)}>
        <svg
          viewBox="0 0 670 366"
          className="block h-auto w-full drop-shadow-[0_8px_6px_#64445a24] motion-safe:animate-enter-smooth dark:brightness-[.85] dark:saturate-[.83] dark:drop-shadow-[0_6px_6px_#20142b44]"
          aria-hidden="true"
        >
          <style>{OFFICE_MOTION_CSS}</style>
          <g dangerouslySetInnerHTML={{ __html: OFFICE_MODEL_SVG }} />
        </svg>

        {seatedMembers.map((member, index) => {
          const [x, y] = SEAT_POSITIONS[index]
          const selected = selectedMemberId === member.id
          const frontSeat = y > 175
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => onSelectMember(member.id)}
              aria-pressed={selected}
              aria-label={member.role ? `${member.name} · ${member.role}` : member.name}
              className={cn(
                'group absolute z-[2] flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-[clamp(2px,.5cqw,4px)] border-white bg-white p-0 transition-[translate,box-shadow,scale] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                'hover:z-[5] hover:-translate-y-[calc(50%+4px)] focus-visible:z-[5] focus-visible:-translate-y-[calc(50%+4px)] focus-visible:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] active:scale-95',
                selected && 'z-[4] -translate-y-[calc(50%+4px)]',
                mobile.officeSeat,
              )}
              style={{
                left: `${x / 6.7}%`,
                top: `${y / 3.66}%`,
                boxShadow: selected
                  ? '0 0 0 3px var(--aurora-purple), 0 0 0 8px color-mix(in srgb, var(--aurora-purple) 19%, transparent), 0 6px 14px #422b6059'
                  : '0 3px 5px #311a4680, 0 9px 16px #311b4d36',
              }}
            >
              <span className="flex size-[clamp(27px,6.3cqw,44px)] items-center justify-center overflow-hidden rounded-full bg-[var(--aurora-neutral)] font-mono text-[10px] font-semibold text-[var(--aurora-ink)]">
                {member.avatarUrl ? (
                  <img src={member.avatarUrl} alt="" className="size-full object-cover" draggable={false} />
                ) : (
                  displayInitials(member.name)
                )}
              </span>

              {member.online && (
                <span
                  className="absolute bottom-0 right-0 size-[clamp(7px,.9cqw,10px)] rounded-full bg-[var(--aurora-green)] ring-2 ring-white motion-safe:animate-pulse-soft"
                  title="Online agora"
                />
              )}

              <span
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute left-1/2 -translate-x-1/2 border-[clamp(5px,1.25cqw,10px)] border-transparent border-t-white transition-[border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  selected
                    ? 'top-[103%] border-t-[var(--aurora-purple)]'
                    : 'top-[97%] group-hover:top-[103%] group-hover:border-t-[var(--aurora-purple)] group-focus-visible:top-[103%] group-focus-visible:border-t-[var(--aurora-purple)]',
                )}
              />
              <span
                className={cn(
                  'pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 origin-bottom whitespace-nowrap rounded-lg bg-[#37304e] px-2.5 py-[5px] text-[clamp(11px,2.2cqw,13.5px)] font-medium leading-tight text-white shadow-[0_3px_7px_#3f2e5633] transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                  frontSeat ? 'top-[calc(100%+13px)]' : 'bottom-[calc(100%+9px)]',
                  selected
                    ? 'visible scale-100 opacity-100'
                    : 'invisible scale-95 opacity-0 group-hover:visible group-hover:scale-100 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:scale-100 group-focus-visible:opacity-100',
                  mobile.officeSeatLabel,
                )}
              >
                {firstNameOf(member.name)}
              </span>
            </button>
          )
        })}

        {overflowMembers.length > 0 && (
          <div
            className={cn(
              'absolute bottom-2 left-1/2 z-[6] flex max-w-[92%] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--aurora-line)] px-2.5 py-1.5 shadow-sm backdrop-blur motion-safe:animate-enter-smooth',
              mobile.officeOverflow
            )}
            style={{ backgroundColor: 'color-mix(in srgb, var(--aurora-canvas) 88%, transparent)' }}
          >
            {overflowMembers.map((member) => {
              const selected = selectedMemberId === member.id
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onSelectMember(member.id)}
                  aria-pressed={selected}
                  aria-label={member.name}
                  title={member.name}
                  className={cn(
                    'relative flex size-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--aurora-neutral)] font-mono text-[9px] font-semibold text-[var(--aurora-ink)] transition-[translate,scale,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] active:scale-95 motion-reduce:transition-none',
                    selected && 'scale-105 ring-2 ring-[var(--aurora-purple)]',
                    mobile.officeOverflowMember,
                  )}
                >
                  {member.avatarUrl ? (
                    <img src={member.avatarUrl} alt="" className="size-full object-cover" draggable={false} />
                  ) : (
                    displayInitials(member.name)
                  )}
                </button>
              )
            })}
          </div>
        )}

        {members.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--aurora-muted)] shadow-xs motion-safe:animate-enter-smooth">
              Nenhuma pessoa cadastrada
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
