/**
 * Animated FF7 Lifestream backdrop — slow green energy drifting and rising
 * wisps over a dark base. Pure CSS (GPU transforms/opacity) so it stays
 * cheap. Respects prefers-reduced-motion via CSS. Sits behind all content.
 */
export function LifestreamBg() {
  return (
    <div className="rb-lifestream" aria-hidden>
      <div className="rb-lifestream__glow" />
      <div className="rb-lifestream__glow rb-lifestream__glow--2" />
      <div className="rb-lifestream__streaks" />
      <div className="rb-lifestream__wisps">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="rb-wisp" style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}
