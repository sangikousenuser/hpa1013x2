"use client";

// みんなの髪気圧ランキング。このサービスを使って参加した人どうしの今日の順位を表示する。

import { useEffect, useState } from "react";
import { NavHead } from "@/components/NavHead";
import { PeopleBoard } from "@/components/PeopleBoard";
import { formatDate } from "@/lib/format";

export default function Ranking() {
  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date()));
  }, []);

  return (
    <>
      <NavHead subtitle={`参加した人の今日の順位${date ? ` ・ ${formatDate(date)}` : ""}`} title="みんなの髪気圧" />
      <PeopleBoard />
    </>
  );
}
