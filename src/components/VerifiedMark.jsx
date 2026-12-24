/** The check mark of a proven Chess.com account. */
export default function VerifiedMark({ size = 18, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Verified Chess.com account" className={"flex-none " + className}>
      <circle cx="12" cy="12" r="11" fill="#2E8B57" />
      <path d="m7 12.5 3.4 3.4L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
