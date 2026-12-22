/// An emoji drawn as an icon: it takes its size from `className`, like the icons of the set. It never says anything by itself: the
/// name goes next to it.
export function Emoji({ emoji, className }: { emoji: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <text x="12" y="12.5" textAnchor="middle" dominantBaseline="central" fontSize="19" fill="currentColor">{emoji}</text>
    </svg>
  );
}
