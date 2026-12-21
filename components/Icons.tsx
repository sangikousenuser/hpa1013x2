// SF Symbols に似せた最小限のアイコン。色は currentColor で受け取る。

export const SunCloud = () => (
  <svg viewBox="0 0 26 22" aria-hidden="true">
    <circle cx="9" cy="8" r="4.2" fill="currentColor" />
    <path d="M9 .8v1.6M2.6 8H1M4.3 3.3 3.2 2.2M13.7 3.3l1.1-1.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M8.5 21h12a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.4 1.6A3.8 3.8 0 0 0 8.5 21z" fill="currentColor" fillOpacity=".85" stroke="#fff" strokeWidth="1.2" />
  </svg>
);

export const CheckCircle = () => (
  <svg viewBox="0 0 22 22" aria-hidden="true">
    <circle cx="11" cy="11" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="M6.5 11.3l3 3 6-6.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Hair = () => (
  <svg viewBox="0 0 22 22" aria-hidden="true">
    <path d="M11 2C6.6 2 4 5.4 4 9.4c0 2.2.5 4.4 1.6 6.2.4-1.9 1-3.6 2-4.9C9.4 9.6 11.6 7.6 12.8 5.5c1 2.6 2.8 4.3 5 5.2.2 1.6.1 3.3-.4 4.9C18.6 13.7 19 11.5 19 9.4 19 5.4 15.4 2 11 2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M5 20.5c1.4-2 3.6-3.2 6-3.2s4.6 1.2 6 3.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const Location = () => (
  <svg viewBox="0 0 18 18" aria-hidden="true">
    <path d="M16.5 1.5 1.8 7.6c-.6.3-.5 1.1.1 1.2l6.1 1.2 1.2 6.1c.1.6.9.7 1.2.1z" fill="currentColor" />
  </svg>
);

export const Camera = () => (
  <svg viewBox="0 0 26 22" aria-hidden="true">
    <path d="M9 3l1.6-2h4.8L17 3h4a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="13" cy="11.5" r="4.3" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export const ArrowRight = () => (
  <svg viewBox="0 0 22 14" className="arrow" aria-hidden="true">
    <path d="M1 7h19M14 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CloudBolt = () => (
  <svg viewBox="0 0 22 20" aria-hidden="true">
    <path d="M6 14h10.5a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.4 1.4A3.4 3.4 0 0 0 6 14z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M11.5 12.5l-2 3.5h3l-2 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** 読み上げ（スピーカー） */
export const Speaker = () => (
  <svg viewBox="0 0 22 20" aria-hidden="true">
    <path d="M3 7h3.5L11 3v14l-4.5-4H3z" fill="currentColor" />
    <path d="M14 6.5a5 5 0 0 1 0 7M16.8 4a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

/** シェア（iOS の共有アイコン） */
export const ShareIcon = () => (
  <svg viewBox="0 0 18 22" aria-hidden="true">
    <path d="M9 13V2M5 5.5 9 1.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 8.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** 順位（表彰台） */
export const Podium = () => (
  <svg viewBox="0 0 26 22" aria-hidden="true">
    <path d="M9 8h8v12H9zM2 13h7v7H2zM17 11h7v9h-7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M13 1.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" fill="currentColor" />
  </svg>
);

/** 時間帯（太陽と月） */
export const SunMoon = () => (
  <svg viewBox="0 0 22 22" aria-hidden="true">
    <path d="M14.5 2.5a7 7 0 1 0 5 11.6A6 6 0 0 1 14.5 2.5z" fill="currentColor" />
    <circle cx="6" cy="6" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

/** 足す（＋） */
export const Plus = () => (
  <svg viewBox="0 0 22 22" aria-hidden="true">
    <path d="M11 3v16M3 11h16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const XMark = () => (
  <svg viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** 撮る向きの絵（正面・右・左） */
export const FaceDir = ({ dir }: { dir: "front" | "right" | "left" }) => {
  // 鼻の位置で向きを表す（画面は鏡のように見えるので、右を向くと鼻は右へ）
  const nose = dir === "front" ? 24 : dir === "right" ? 31 : 17;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <ellipse cx="24" cy="26" rx="13" ry="16" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 22c1-10 7-14 13-14s12 4 13 14" fill="currentColor" opacity="0.25" />
      <path d={`M${nose} 24l${dir === "left" ? -3 : 3} 6h${dir === "left" ? 3 : -3}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
