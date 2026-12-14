/** A handful of 20px line icons, drawn for Blue-Box. */

const PATHS = {
  today: "M3.5 6.5h13v10h-13zM3.5 9.5h13M7 4v3M13 4v3M7 13h2.5",
  pact: "M2.5 7 8 4.5 13.5 7 8 9.5ZM6.5 12.5 12 10l5.5 2.5L12 15Z",
  match: "M8.5 14a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11ZM12.5 12.5l4.5 4.5",
  profile:
    "M10 10a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM3.5 17c.8-3 3.4-4.5 6.5-4.5s5.7 1.5 6.5 4.5",
  review: "M4 3.5h12v13H4zM7 7.5h6M7 10.5h6M7 13.5h3.5",
  sun: "M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM10 2v1.75M10 16.25V18M2 10h1.75M16.25 10H18M4.3 4.3l1.25 1.25M14.45 14.45l1.25 1.25M4.3 15.7l1.25-1.25M14.45 5.55l1.25-1.25",
  moon: "M16.5 12.2A6.75 6.75 0 0 1 7.8 3.5a6.75 6.75 0 1 0 8.7 8.7Z",
  check: "M4.5 10.5 8 14l7.5-8",
  arrow: "M4 10h12M11.5 5.5 16 10l-4.5 4.5",
  circle: "M10 14.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z"
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
