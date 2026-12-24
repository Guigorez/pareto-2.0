import { cn } from "@/lib/utils";

const BOXES: ReadonlyArray<readonly [number, number, string, string, string]> = [
  [30, 1, "#ffcc7c", "#cc794c", "#f7a85f"],
  [13, 24, "#d2c4fa", "#8158b7", "#a887df"],
  [46, 26, "#9ee0cb", "#328574", "#5ab8a1"],
];

export function ProductPalletIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 90 72"
      width={46}
      height={38}
      aria-hidden="true"
      className={cn(
        "group/pallet shrink-0 overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        className,
      )}
    >
      <path fill="#ab705a" d="M1 45L44 33 88 46V54L46 69 1 54Z" />
      <path fill="#77465a" d="M46 61L88 46V54L46 69Z" />
      <path fill="#ffce94" d="M1 45L43 32 88 46 46 61Z" />
      {BOXES.map(([x, y, a, b, c], index) => (
        <g
          key={`${x}-${y}`}
          className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/pallet:-translate-y-1 motion-safe:group-hover/transit:-translate-y-1 motion-reduce:transition-none"
          style={{ transitionDelay: `${index * 45}ms` }}
        >
          <g transform={`translate(${x} ${y})`}>
            <path fill={b} d="M0 6L16 12V33L0 27Z" />
            <path fill={c} d="M16 12L32 6V27L16 33Z" />
            <path fill={a} d="M0 6L16 0 32 6 16 12Z" />
            <path opacity=".88" fill="#fff1cf" d="M6 4L11 2 27 8V15L22 17V10Z" />
            <path stroke="#fff7d7" strokeWidth="3" d="M4 18l7 3" />
          </g>
        </g>
      ))}
    </svg>
  );
}
