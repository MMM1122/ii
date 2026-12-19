import { ImageResponse } from "next/og";

export const alt = "The Invisible Internet: an interactive networking and cybersecurity laboratory";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// A small fixed topology, drawn as the share card's background.
const NODES: [number, number, string][] = [
  [760, 150, "#55DCEB"], [930, 110, "#A18BFA"], [1080, 210, "#55DCEB"], [840, 300, "#24C6A7"],
  [1010, 360, "#24C6A7"], [720, 420, "#F5BA68"], [900, 480, "#55DCEB"], [1100, 450, "#A18BFA"],
];
const LINKS: [number, number][] = [[0, 1], [1, 2], [0, 3], [1, 3], [3, 4], [2, 4], [3, 5], [5, 6], [4, 6], [4, 7], [6, 7]];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#080D16", position: "relative", fontFamily: "sans-serif" }}>
        <svg width="1200" height="630" style={{ position: "absolute", left: 0, top: 0 }}>
          {LINKS.map(([a, b]) => (
            <line key={`${a}-${b}`} x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]} stroke="#2B3D53" strokeWidth="2" />
          ))}
          {LINKS.slice(0, 6).map(([a, b], i) => {
            const f = 0.3 + (i % 3) * 0.2;
            return <circle key={`p${i}`} cx={NODES[a][0] + (NODES[b][0] - NODES[a][0]) * f} cy={NODES[a][1] + (NODES[b][1] - NODES[a][1]) * f} r="5" fill="#55DCEB" />;
          })}
          {NODES.map(([x, y, c], i) => (
            <circle key={i} cx={x} cy={y} r="14" fill="#101925" stroke={c} strokeWidth="3" />
          ))}
        </svg>
        <div style={{ display: "flex", flexDirection: "column", padding: "90px 80px", width: 700 }}>
          <div style={{ fontSize: 20, letterSpacing: 4, color: "#55DCEB", textTransform: "uppercase" }}>Networking & security laboratory</div>
          <div style={{ fontSize: 76, fontWeight: 700, color: "#E4ECF5", marginTop: 28, lineHeight: 1.05 }}>The Invisible Internet</div>
          <div style={{ fontSize: 30, color: "#9AABBF", marginTop: 28, lineHeight: 1.35 }}>See the invisible. Understand the system. Question its trust.</div>
        </div>
      </div>
    ),
    size,
  );
}
