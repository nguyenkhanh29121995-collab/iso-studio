/** Iso Studio's mark: one block — lime top (the studio), lilac side (API), mint side (Draw). */
export function Logo({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 40 40" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <polygon points="5,12 20,20.5 20,36 5,27.5" fill="#b3a8f0" stroke="#2b2a27" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="35,12 20,20.5 20,36 35,27.5" fill="#8fcfb2" stroke="#2b2a27" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="5,12 20,3.5 35,12 20,20.5" fill="#b9e08d" stroke="#2b2a27" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M13.5 12.2 L20 8.6 L26.5 12.2" fill="none" stroke="#2b2a27" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
    </svg>
  );
}
