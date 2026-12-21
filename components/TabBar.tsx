"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadProfile } from "@/lib/store";
import { CheckCircle, Plus, Podium, SunCloud } from "./Icons";

const TABS = [
  { href: "/", label: "予報", Icon: SunCloud },
  { href: "/check", label: "今夜の髪", Icon: CheckCircle },
  { href: "/ranking", label: "ランキング", Icon: Podium },
];

/**
 * 浮いている Liquid Glass のタブバー。下にスクロールすると小さくなる（tabBarMinimizeBehavior(.onScrollDown)）。
 * 予報の画面では、右に髪の登録へ行く丸い＋ボタンを並べる（iOS のタブバー横のボタンと同じ置き方）
 */
export function TabBar() {
  const path = usePathname();
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > last + 6 && y > 80) setMinimized(true);
      else if (y < last - 6 || y <= 80) setMinimized(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // 髪を登録済みのときだけ＋を出す（まだなら予報の画面に登録の案内が出る）
  const [registered, setRegistered] = useState(false);
  useEffect(() => {
    setMinimized(false);
    setRegistered(loadProfile() !== null);
  }, [path]);
  const showAdd = path === "/" && registered;

  return (
    <div className="tab-dock">
      <nav
        className="tab-bar glass"
        data-minimized={minimized || undefined}
        style={{ "--active": TABS.findIndex((t) => t.href === path), "--tabs": TABS.length } as React.CSSProperties}
      >
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onFocus={() => setMinimized(false)}>
            <Icon />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {showAdd && (
        <Link href="/setup" className="tab-add glass glass-interactive" aria-label="髪を登録し直す" title="髪を登録し直す">
          <Plus />
        </Link>
      )}
    </div>
  );
}
