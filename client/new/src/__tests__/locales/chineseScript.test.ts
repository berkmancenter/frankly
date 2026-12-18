import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Characters that exist only in one script. Not exhaustive, but a translation
// written in the wrong script will almost always contain at least one of them.
const SIMPLIFIED_ONLY =
  "长为个并这们发务业体东车门问时间开关还进见说话语学电写读书国应该点击请输账户员络网页记录设计选择条项会议评论创删编辑确认错误无访权检闭启显隐预览组织讨过滤标签结载链与参来备头经历观声频尝试续仅让么从动场获验证码总样对给没";
const TRADITIONAL_ONLY =
  "長為個並這們發務業體東車門問時間開關還進見說話語學電寫讀書國應該點擊請輸帳戶員絡網頁記錄設計選擇條項會議評論創刪編輯確認錯誤無訪權檢閉啟顯隱預覽組織討過濾標籤結載鏈與參來備頭經歷觀聲頻嘗試續僅讓麼從動場獲驗證碼總樣對給沒";

function translations(locale: string): Map<string, string> {
  const path = resolve(__dirname, `../../locales/${locale}/messages.po`);
  const text = readFileSync(path, "utf8");
  const out = new Map<string, string>();
  for (const m of text.matchAll(/^msgid "(.+)"\nmsgstr "(.*)"$/gm)) {
    out.set(m[1], m[2]);
  }
  return out;
}

function offenders(locale: string, forbidden: string): string[] {
  const chars = new Set(forbidden);
  return [...translations(locale)]
    .filter(([, msgstr]) => [...msgstr].some((c) => chars.has(c)))
    .map(([msgid, msgstr]) => `${msgid} -> ${msgstr}`);
}

describe("Chinese catalogs use a single writing system", () => {
  it("zh-Hant-TW contains no Simplified characters", () => {
    expect(offenders("zh-Hant-TW", SIMPLIFIED_ONLY)).toEqual([]);
  });

  it("zh contains no Traditional characters", () => {
    expect(offenders("zh", TRADITIONAL_ONLY)).toEqual([]);
  });
});
