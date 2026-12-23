/**
 * phase-status-lib.mjs — phase-status.js の判定ロジック（純関数）
 *
 * Phase は累積で判定する。
 *   Phase 1: originalText
 *   Phase 2: originalText + commentary
 *   Phase 3: originalText + commentary + osakaText
 *   Phase 4: originalText + commentary + osakaText + commentaryOsaka
 * 途中の欄が抜けているのに上位の欄だけある条（例: commentaryOsaka はあるが commentary が無い）は、
 * 到達した累積フェーズに数えたうえで「欠落あり」として別に返す。
 */

export const PHASE_FIELDS = ['originalText', 'commentary', 'osakaText', 'commentaryOsaka'];

const filled = (v) =>
  Array.isArray(v) ? v.some((x) => typeof x === 'string' && x.trim() !== '') : !!v;

/**
 * @returns {{ phase: number, gaps: string[] }}
 *   phase: 累積で到達したフェーズ（0 = originalText が無い＝未着手）
 *   gaps: 到達フェーズより上の欄があるのに、その手前で抜けている欄の名前
 */
export function classifyPhase(data) {
  const has = PHASE_FIELDS.map((f) => filled(data?.[f]));
  let phase = 0;
  while (phase < PHASE_FIELDS.length && has[phase]) phase++;
  const gaps = [];
  for (let i = phase; i < PHASE_FIELDS.length; i++) {
    if (!has[i] && has.slice(i + 1).some(Boolean)) gaps.push(PHASE_FIELDS[i]);
  }
  return { phase, gaps };
}
