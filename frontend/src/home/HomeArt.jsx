// The drawings of the Home page. All of them are decoration: a screen reader skips them.
const petals = (x, y, s, fill) => [0, 90, 180, 270].map((a) => `<ellipse cx='${x}' cy='${y - s * .58}' rx='${s * .24}' ry='${s * .46}' fill='${fill}' transform='rotate(${a} ${x} ${y})'/>`).join("");
const dots = (x, y, d, r) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<circle cx='${x + a * d}' cy='${y + b * d}' r='${r}' fill='#f9c89b'/>`).join("");
const url = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
const motif = (x, y) => petals(x, y, 20, "#ffffff") + dots(x, y, 9.5, 3) + `<circle cx='${x}' cy='${y}' r='2.6' fill='#f9c89b'/>`;
const PRINT = url(88, 88, motif(22, 22) + motif(66, 66) + [[66, 22], [22, 66]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='2.4' fill='#ffffff'/>`).join(""));
export const SMALL = url(56, 56, petals(28, 28, 15, "#ffffff") + `<circle cx='28' cy='28' r='2.4' fill='#f9c89b'/><circle cx='0' cy='0' r='2.2' fill='#fff'/><circle cx='56' cy='0' r='2.2' fill='#fff'/><circle cx='0' cy='56' r='2.2' fill='#fff'/><circle cx='56' cy='56' r='2.2' fill='#fff'/>`);
export const ZIGZAG = url(22, 26, "<path d='M2 23 11 5l9 18z' fill='#fff'/><circle cx='11' cy='17.5' r='2.3' fill='#083935'/>");
const weave = (a) => url(6, 6, `<path d='M0 1.5h3M3 4.5h3M1.5 3v3M4.5 0v3' stroke='${a}' stroke-width='.9'/>`);
// One wave is 200 high and repeats, so moving it by 200 shows no seam.
const WAVE = url(90, 200, "<path d='M0 0H42C78 34 78 66 42 100S6 166 42 200H0z' fill='#0b4f4a'/>");

const Flower = ({ c, size, className }) => (
  <svg className={`hm-flower ${className}`} width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true">
    {[0, 90, 180, 270].map((a) => <ellipse key={a} cy="-10.5" rx="5" ry="8.5" fill={c} transform={`rotate(${a})`} />)}<circle r="2.4" fill="#0b4f4a" />
  </svg>
);
export const HeroArt = () => (
  <div className="hm-art" aria-hidden="true">
    <div className="hm-cloth"><i style={{ backgroundImage: PRINT }} /></div>
    <div className="hm-hem"><i style={{ backgroundImage: ZIGZAG }} /></div>
    <i className="hm-wave" style={{ backgroundImage: WAVE }} />
    <Flower c="#7cc4bb" size={48} className="a" /><Flower c="#f9c89b" size={30} className="b" /><Flower c="#7cc4bb" size={38} className="c" />
  </div>
);

// value: 0 to 100 of the circle, or of the half circle
export const Ring = ({ value, colour, half }) => (
  <svg className="hm-ring" width={half ? 72 : 56} height={half ? 42 : 56} viewBox={half ? "0 0 72 42" : "0 0 56 56"} aria-hidden="true">
    {["hm-track", "hm-fill"].map((c) => {
      const p = { className: c, pathLength: 100, fill: "none", stroke: colour, strokeWidth: half ? 9 : 6, ...(c === "hm-fill" && { strokeDasharray: "100 100", strokeDashoffset: 100 - value, opacity: value ? 1 : 0 }) };
      return half ? <path key={c} {...p} d="M6 38a30 30 0 0 1 60 0" /> : <circle key={c} {...p} cx="28" cy="28" r="23" transform="rotate(-90 28 28)" />;
    })}
  </svg>
);
export const Crown = () => (
  <span className="hm-crown" aria-hidden="true"><svg width="46" height="26" viewBox="0 0 46 26">
    <path d="M12 21 10 8l7 5 6-9 6 9 7-5-2 13z" fill="#f7b21a" /><path d="M4 5v6M1 8h6M42 3v6M39 6h6" stroke="#e8833a" strokeWidth="1.8" strokeLinecap="round" />
  </svg></span>
);

const STEPS = [
  ["Grey fabric", "Arrives from the party", "#cdc5b6", weave("#a89f8d")], ["Bleaching", "Cleaned and whitened", "#f3f3ee", weave("#d9d9d0")],
  ["Dyeing", "Takes its base colour", "#14877d", weave("#0f766e")], ["Printing", "The design goes on", "#14877d", SMALL], ["Finishing", "Final look and feel", "#14877d", SMALL],
];
export const FabricSteps = () => (
  <div className="hm-steps">
    <div className="hm-line" aria-hidden="true"><i /></div>
    <ol>{STEPS.map(([name, text, colour, image], i) => (
      <li key={name} style={{ "--s": i }}>
        <div className={`hm-swatch${i > 2 ? " print" : ""}`} style={{ backgroundColor: colour }} aria-hidden="true"><i style={{ backgroundImage: image }} />{i === 4 && <b />}</div>
        <strong data-name={name}>{name}</strong><span>{text}</span>
      </li>
    ))}</ol>
  </div>
);
