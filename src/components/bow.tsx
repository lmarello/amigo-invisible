export function Bow({
  className,
  ribbon = "#FFC94A",
  knot = "#E5A91D",
}: {
  className?: string;
  ribbon?: string;
  knot?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 84 48" className={className}>
      <path d="M42 30C30 4 6 0 5 16C4 32 26 36 42 30Z" fill={ribbon} />
      <path d="M42 30C54 4 78 0 79 16C80 32 58 36 42 30Z" fill={ribbon} />
      <rect x="33" y="20" width="18" height="18" rx="6" fill={knot} />
    </svg>
  );
}
