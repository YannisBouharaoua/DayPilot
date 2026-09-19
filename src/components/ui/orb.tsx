/**
 * IRO's presence: a nebula in a glass sphere (see styles/orb.css).
 * `state` drives its motion so the user can read what is happening
 * without a spinner: idle · listening (typing) · thinking · working (a
 * tool is running) · writing (text streaming) · success · error.
 *
 * The liquid look comes from an SVG turbulence filter that warps the
 * colored gas; `OrbDefs` must be rendered once per page (the shell does).
 */
export type OrbState = "idle" | "listening" | "thinking" | "working" | "writing" | "success" | "error";

export function Orb({ size = "md", state = "idle", className = "", label }: { size?: "sm" | "md" | "lg"; state?: OrbState; className?: string; label?: string }) {
  return <span className={`orb ${size === "sm" ? "orb-sm" : size === "lg" ? "orb-lg" : ""} ${className}`.replace(/\s+/g, " ").trim()} data-state={state} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : "true"}>
    <i className="orb-corona"/>
    <i className="orb-gas"><u className="orb-fluid"><b className="orb-blob orb-blob-1"/><b className="orb-blob orb-blob-2"/><b className="orb-blob orb-blob-3"/><b className="orb-blob orb-blob-4"/></u></i>
    <i className="orb-iris"/>
    <i className="orb-shell"/>
  </span>;
}

/** The turbulence filters the orb warps its gas with. Animated with SMIL so the fluid never settles. */
export function OrbDefs() {
  return <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
    <defs>
      <filter id="orb-liquid" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.017" numOctaves="3" seed="7" result="noise">
          <animate attributeName="baseFrequency" values="0.011 0.017;0.019 0.011;0.013 0.021;0.011 0.017" dur="14s" repeatCount="indefinite"/>
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="34" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="orb-liquid-sm" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.05 0.07" numOctaves="2" seed="3" result="noise">
          <animate attributeName="baseFrequency" values="0.05 0.07;0.07 0.05;0.05 0.07" dur="10s" repeatCount="indefinite"/>
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="9" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  </svg>;
}
