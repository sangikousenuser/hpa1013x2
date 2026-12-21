"use client";

// 撮影の案内に使う振動。
// Android などは Vibration API で震わせる。iPhone の Safari には Vibration API がないので、
// iOS 18 からの「スイッチ」（<input type="checkbox" switch>）を切り替えたときに出る触覚を使う。
// iPhone の触覚は 1 回ずつの「コツッ」なので、パターンは間をあけて回数で表す。

function iosTap() {
  const label = document.createElement("label");
  label.ariaHidden = "true";
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}

/** 振動のパターン（ミリ秒）。[震える, 止まる, 震える, …] */
export function haptic(pattern: number[]) {
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
    return;
  }
  // 震える区間の始まりごとに 1 回たたく
  let t = 0;
  pattern.forEach((ms, i) => {
    if (i % 2 === 0) setTimeout(iosTap, t);
    t += ms;
  });
}

export const HAPTIC = {
  /** 目標の向きに近づくあいだの「コツ」 */
  tick: [8],
  /** 向きが合って、止まって待ちはじめた */
  aligned: [25],
  /** 撮れた */
  shot: [40, 70, 40],
  /** 全部撮れた */
  done: [40, 70, 40, 70, 90],
};
