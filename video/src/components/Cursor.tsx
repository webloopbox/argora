import React from "react";

// A crisp pointer drawn by the edit (headless recording has none). It dips a
// little on each press, and every click leaves a soft expanding ring.
export const Cursor: React.FC<{
  x: number;
  y: number;
  size?: number;
  /** Seconds since the most recent mouse-down (Infinity if none yet). */
  sinceClick: number;
}> = ({ x, y, size = 30, sinceClick }) => {
  const press = sinceClick >= 0 && sinceClick < 0.22 ? Math.sin((sinceClick / 0.22) * Math.PI) : 0;
  const scale = 1 - 0.16 * press;
  const ring = sinceClick >= 0 && sinceClick < 0.55 ? sinceClick / 0.55 : -1;

  return (
    <>
      {ring >= 0 ? (
        <div
          style={{
            position: "absolute",
            left: x,
            top: y,
            width: 0,
            height: 0,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -(10 + 34 * ring),
              top: -(10 + 34 * ring),
              width: 2 * (10 + 34 * ring),
              height: 2 * (10 + 34 * ring),
              borderRadius: "50%",
              border: `2.5px solid rgba(59, 130, 246, ${0.55 * (1 - ring)})`,
              background: `rgba(59, 130, 246, ${0.12 * (1 - ring)})`,
            }}
          />
        </div>
      ) : null}
      <svg
        width={size}
        height={size * 1.25}
        viewBox="0 0 24 30"
        style={{
          position: "absolute",
          left: x - size * 0.16,
          top: y - size * 0.08,
          transform: `scale(${scale})`,
          transformOrigin: "16% 8%",
          filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.35))",
          overflow: "visible",
        }}
      >
        <path
          d="M3.5 2.2 L3.5 23.6 L8.6 18.9 L12.1 27.1 L15.6 25.6 L12.2 17.6 L19.3 17.6 Z"
          fill="#111"
          stroke="#fff"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
};
