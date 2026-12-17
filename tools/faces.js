// 表情の見本を一覧で撮る
export const FACES = [
  {}, // 通常
  { lidU: 0.55, lidL: 0.35, smile: 0.6, blush: 0.6, glow: 0.4 }, // 気持ちいい
  { lidU: 1, lidL: 1, smile: 1, mouth: 0.25, blush: 1, glow: 1, browAng: 0.4 }, // とても
  { lidU: 0.7, lidL: 0.6, browAng: 0.8, browY: 0.5, mouth: 0.45, smile: 0.4, lookX: 0.6 }, // くすぐったい
  { lidU: 1, lidL: 1, browAng: 1, browY: -0.4, wrinkle: 1, mouth: 0.15 }, // 痛い
  { lidU: 0.45, browAng: -0.4, browY: -0.3, wrinkle: 0.5, lookX: -0.6 }, // 不快
  { lidU: 0.3, lidL: 0.25, browAng: -1, browY: -0.6, wrinkle: 1, red: 0.4, pupil: 0.7 }, // 怒り
  { lidU: 0, lidL: 0, browAng: -1, browY: -0.2, wrinkle: 1, red: 1, mouth: 1, pupil: 0.55 }, // 激怒
  { lidU: 0.85, lidL: 0.3, mouth: 0.7, browY: 0.3, browAng: 0.3 }, // 眠気
  { lidU: 1, lidL: 1, mouth: 0.12, blush: 0.3, browY: -0.2 }, // 熟睡
  { lidU: 0, lidL: 0, pupil: 0.45, browY: 1 }, // 目を見開く
  { lidU: 0.2, lookX: 0, lookY: 0, pupil: 0.6, browY: 0 }, // 静止して睨む
]
