// iOS の大きいタイトル。スクロールすると上部に小さいタイトルが出て、
// 内容が上端でぼける（scroll edge effect）。動きは CSS の scroll-driven animation で付ける。

export function NavHead({ subtitle, title, children }: { subtitle: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <>
      <div className="nav-inline" aria-hidden="true">
        {title}
      </div>
      <header className="nav-head">
        <div>
          <p>{subtitle}</p>
          <h1>{title}</h1>
        </div>
        {children}
      </header>
    </>
  );
}
