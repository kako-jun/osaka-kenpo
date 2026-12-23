import { describe, it, expect } from 'vitest';
import { classifyPhase } from './phase-status-lib.mjs';

const A = ['a'];
describe('classifyPhase（累積判定）', () => {
  it('originalText なしは未着手', () => {
    expect(classifyPhase({}).phase).toBe(0);
  });
  it('Phase 1〜4 は手前の欄が全て揃ったときだけ上がる', () => {
    expect(classifyPhase({ originalText: A }).phase).toBe(1);
    expect(classifyPhase({ originalText: A, commentary: A }).phase).toBe(2);
    expect(classifyPhase({ originalText: A, commentary: A, osakaText: A }).phase).toBe(3);
    expect(
      classifyPhase({ originalText: A, commentary: A, osakaText: A, commentaryOsaka: A })
    ).toEqual({ phase: 4, gaps: [] });
  });
  it('途中の欄が空で上位だけある条は到達フェーズに留め、欠落として返す', () => {
    expect(classifyPhase({ originalText: A, commentaryOsaka: A, osakaText: A })).toEqual({
      phase: 1,
      gaps: ['commentary'],
    });
    expect(classifyPhase({ originalText: A, commentary: A, commentaryOsaka: A })).toEqual({
      phase: 2,
      gaps: ['osakaText'],
    });
  });
  it('空白だけの欄は空とみなす', () => {
    expect(classifyPhase({ originalText: A, commentary: [' '] }).phase).toBe(1);
  });
});
