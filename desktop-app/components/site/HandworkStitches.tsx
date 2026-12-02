/** A woven meter: a row of stitches, lit up to the share used. Fills its line at any width. */
export function Stitches({ value, count = 48, label, tone }: { value: number; count?: number; label: string; tone?: 'warn' }) {
  const share = Math.min(1, Math.max(0, value));
  const lit = share > 0 ? Math.max(1, Math.round(share * count)) : 0;
  return <span className="handwork-stitch-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} data-tone={tone}>
    {Array.from({ length: count }, (_, index) => <i key={index} data-lit={index < lit || undefined} />)}
  </span>;
}
