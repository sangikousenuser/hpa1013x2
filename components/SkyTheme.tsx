"use client";

import { useEffect } from "react";
import { applySky } from "@/lib/timeOfDay";

/** 時間帯の空の色を保ち、1 分ごとに見直す（夕方になれば、開いたままでも夕焼けに変わる） */
export function SkyTheme() {
  useEffect(() => {
    applySky();
    const id = setInterval(() => applySky(), 60_000);
    const onVisible = () => document.visibilityState === "visible" && applySky();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
