// Placeholder shield/seal — NOT the real ORPP government emblem.
export function Shield({ size = 84 }: { size?: number }) {
  return (
    <svg className="shield" width={size} height={size} viewBox="0 0 84 84" fill="none">
      <path
        d="M42 4 72 15v24c0 20-13 33-30 41C25 72 12 59 12 39V15L42 4Z"
        fill="#1e2a5a"
        stroke="#e0a92e"
        strokeWidth="3"
      />
      <path d="M30 42l9 9 17-20" stroke="#e0a92e" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <text x="42" y="70" textAnchor="middle" fontSize="9" fill="#cfd6ee" fontFamily="sans-serif">ORG</text>
    </svg>
  );
}
