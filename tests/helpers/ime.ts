import type { Locator, Page } from "@playwright/test";

export interface TypeKoreanViaImeOptions {
  /** 각 조합 단계 사이 지연(ms). 기본 30ms. */
  stepDelayMs?: number;
  /** 마지막 음절을 확정(insertText)하지 않고 조합 중 상태로 남겨둘지 여부. */
  keepLastComposing?: boolean;
}

/**
 * Chromium CDP IME API로 실제 한글 조합(composition) 입력을 시뮬레이션한다.
 * `locator.fill()`은 완성 문자열을 한 번에 넣어 한글 IME 조합 깨짐을 잡지 못하므로,
 * URL 동기화·디바운스 등이 붙은 검색창 회귀 테스트에 사용한다.
 */
export async function typeKoreanViaIme(
  page: Page,
  locator: Locator,
  syllables: string[][],
  options: TypeKoreanViaImeOptions = {},
): Promise<void> {
  const { stepDelayMs = 30, keepLastComposing = false } = options;
  await locator.click();
  const cdp = await page.context().newCDPSession(page);
  try {
    for (let i = 0; i < syllables.length; i += 1) {
      const stages = syllables[i];
      if (!stages.length) continue;
      for (const text of stages) {
        await cdp.send("Input.imeSetComposition", {
          text,
          selectionStart: text.length,
          selectionEnd: text.length,
        });
        if (stepDelayMs > 0) await page.waitForTimeout(stepDelayMs);
      }
      const isLast = i === syllables.length - 1;
      if (!isLast || !keepLastComposing) {
        const committed = stages[stages.length - 1];
        await cdp.send("Input.insertText", { text: committed });
        if (stepDelayMs > 0) await page.waitForTimeout(stepDelayMs);
      }
    }
  } finally {
    await cdp.detach();
  }
}
