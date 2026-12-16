// Orbitron outlines (SIL OFL). Pointer treatment inspired by React Bits Tech Text.
const glyphs = [
  [2, 45, "M5.22 42V9.99Q5.22 5.58 9.2 3.08Q11.03 2 13.21 2H37.18Q41.2 2 44.12 5.98Q45.22 7.8 45.22 9.99V42H37.13V28.86H13.22V42ZM13.22 20.81H37.13V10.37Q37.13 10.05 36.81 10.05H13.54Q13.22 10.05 13.22 10.37Z"],
  [47, 42, "M50.31 42V1.94H58.31V33.95H90.31V42Z"],
  [89, 11, "M91.13 42V2H99.05V42Z"],
  [100, 45, "M102.93 42V9.99Q102.93 5.58 106.91 3.08Q108.74 2 110.92 2H134.89Q138.91 2 141.83 5.98Q142.93 7.8 142.93 9.99V42H134.84V28.86H110.93V42ZM110.93 20.81H134.84V10.37Q134.84 10.05 134.52 10.05H111.26Q110.93 10.05 110.93 10.37Z"],
  [145, 45, "M155.82 42Q147.83 42 147.83 34.01V30.61H155.83V33.63Q155.83 33.95 156.15 33.95H179.41Q179.74 33.95 179.74 33.63V26.34Q179.74 26.03 179.41 26.03H155.82Q147.83 26.03 147.83 18.04V9.99Q147.83 2 155.82 2H179.84Q187.83 2 187.83 9.99V13.39H179.74V10.37Q179.74 10.05 179.41 10.05H156.15Q155.83 10.05 155.83 10.37V17.66Q155.83 17.97 156.15 17.97H179.84Q187.83 17.97 187.83 25.96V34.01Q187.83 42 179.84 42Z"],
];

export default function AliasWordmark() {
  return (
    <>
      <span className="alias-wordmark__text">Alias</span>
      <svg
        className="alias-wordmark__vector"
        viewBox="0 0 191.5 44"
        aria-hidden="true"
        focusable="false"
      >
        {glyphs.map(([x, width, outline]) => (
          <g key={x} className="alias-wordmark__letter">
            <rect x={x} y="0" width={width} height="44" fill="transparent" />
            <path className="alias-wordmark__fill" d={outline} />
            <path className="alias-wordmark__outline" d={outline} />
          </g>
        ))}
      </svg>
    </>
  );
}
