/** Logoen: avrundet kvadrat med gradient og hvit hake. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="flex-none">
      <defs>
        <linearGradient id="vv-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a1a" />
          <stop offset="1" stopColor="#ff2d55" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#vv-logo)" />
      <path d="M9.5 16.5l4.3 4.3L22.8 11.5" stroke="white" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <Logo />
      Varselvakt
    </span>
  );
}
