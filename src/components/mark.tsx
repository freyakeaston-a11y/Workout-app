export function Mark({ size }: { size: number }) {
  const s = size / 512;
  return (
    <div style={{ width: size, height: size, background: "#0a0a0b", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={360 * s} height={200 * s} viewBox="0 0 360 200">
        <polyline
          points="10,110 95,110 130,30 175,175 215,70 240,110 350,110"
          fill="none"
          stroke="#c8f65d"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
