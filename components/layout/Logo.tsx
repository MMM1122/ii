export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="5" cy="6" r="2" stroke="var(--cyan)" strokeWidth="1.4" />
      <circle cx="19" cy="5" r="2" stroke="var(--violet)" strokeWidth="1.4" />
      <circle cx="12" cy="13" r="2.4" stroke="var(--teal)" strokeWidth="1.4" />
      <circle cx="6" cy="19" r="2" stroke="var(--amber)" strokeWidth="1.4" />
      <circle cx="19" cy="18" r="2" stroke="var(--cyan)" strokeWidth="1.4" />
      <path d="M6.6 7.3 10.3 11.4M17.5 6.5l-3.8 4.8M7.4 17.8l2.9-3M16.9 16.9l-3-2.4" stroke="var(--line-strong)" strokeWidth="1.1" />
    </svg>
  );
}
