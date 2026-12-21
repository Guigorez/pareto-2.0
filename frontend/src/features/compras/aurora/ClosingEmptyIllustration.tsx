import type { JSX } from "react";

export function ClosingEmptyIllustration({
  className,
}: {
  className?: string;
}): JSX.Element {
  return (
    <svg
      className={className}
      aria-hidden="true"
      viewBox="0 0 256 142"
      width={120}
      height={100}
      fill="none"
    >
      <ellipse fill="#9f85c5" opacity=".16" cx="130" cy="124" rx="104" ry="12" />
      <g transform="rotate(-9 117 65)">
        <rect x="54" y="22" width="112" height="102" fill="#9371ca" rx="6" />
        <rect x="59" y="20" width="102" height="98" rx="4" fill="#c0adf6" />
        <rect x="66" y="26" width="88" height="97" fill="#e9e3ff" />
        <path d="M61 22H152V115H61Z" fill="#fff9ec" />
        <rect x="87" y="14" width="43" height="15" rx="4" fill="#654983" />
        <circle
          cx="108.5"
          cy="15"
          r="6.5"
          stroke="#654983"
          fill="none"
          strokeWidth="4"
        />
        <path d="M73 43H115" stroke="#675395" strokeWidth="6" />
        <path
          d="M73 56H141M73 64H124M73 72H134M73 86H104"
          stroke="#e7cfbc"
          strokeWidth="4"
        />
        <path
          d="M73 104q9-29 7-7 18-23 13 2l17-4"
          stroke="#813476"
          strokeWidth="2"
          fill="none"
        />
      </g>
      <g transform="rotate(9 173 82)">
        <rect x="143" y="40" width="62" height="85" rx="8" fill="#35415f" />
        <rect x="143" y="36" width="62" height="84" rx="8" fill="#505680" />
        <rect x="151" y="44" width="46" height="16" rx="3" fill="#9fdacc" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={151 + (i % 3) * 16}
            y={66 + Math.floor(i / 3) * 12}
            width="13"
            height="9"
            rx="2"
            fill={i % 3 === 2 ? "#f9ac66" : "#cbc8ea"}
          />
        ))}
      </g>
      <path
        fill="#efa05c"
        d="M45 59l-6 16-6-16-15-5 15-5 6-16 6 16 14 5ZM219 39l-3 9-3-9-10-4 10-3 3-9 3 9 10 3Z"
      />
    </svg>
  );
}
