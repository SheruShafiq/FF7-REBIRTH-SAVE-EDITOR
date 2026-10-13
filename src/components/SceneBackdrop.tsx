/**
 * Full-screen game key art behind the whole app, like the backdrop of the
 * in-game menus. "vivid" shows the art (load screen, Overview); "dim" blurs
 * and darkens it so editor pages stay readable. Switching modes cross-fades
 * instead of swapping backgrounds, so navigation never flashes, and the art
 * fades in over a matching color wash once it has loaded.
 */
import { useState } from "react";

import { assetPath } from "../core/assets";

export function SceneBackdrop({ mode }: { mode: "vivid" | "dim" }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`rb-scene rb-scene--${mode}${loaded ? " rb-scene--loaded" : ""}`} aria-hidden>
      <img
        className="rb-scene__art"
        src={assetPath("game-assets/backgrounds/menu-bg.webp")}
        alt=""
        decoding="async"
        // Already cached (e.g. after the load screen): show it without a fade.
        ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoaded(true); }}
        onLoad={() => setLoaded(true)}
      />
      <div className="rb-scene__shade" />
      <div className="rb-scene__wisps">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="rb-wisp" style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}
