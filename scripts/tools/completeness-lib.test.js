import { describe, it, expect } from 'vitest';
import {
  normalizeText,
  expandNum,
  collectMainArticles,
  collectSupplUnits,
  compareLaw,
  compareOriginal,
  failureCount,
  fieldFilled,
  emptyFields,
  classifyStem,
  toKanjiNumber,
} from './completeness-lib.mjs';

const sent = (t) => ({
  tag: 'ParagraphSentence',
  attr: {},
  children: [{ tag: 'Sentence', attr: {}, children: [t] }],
});
const para = (num, t, extra = []) => ({
  tag: 'Paragraph',
  attr: { Num: String(num) },
  children: [{ tag: 'ParagraphNum', attr: {}, children: [] }, sent(t), ...extra],
});
const article = (num, paras) => ({
  tag: 'Article',
  attr: { Num: num },
  children: [{ tag: 'ArticleTitle', attr: {}, children: ['第x条'] }, ...paras],
});
const law = (mainArticles, suppls = []) => ({
  tag: 'Law',
  attr: {},
  children: [
    {
      tag: 'LawBody',
      attr: {},
      children: [{ tag: 'MainProvision', attr: {}, children: mainArticles }, ...suppls],
    },
  ],
});

describe('normalizeText', () => {
  it('全角半角・空白・字体の揺れを畳む', () => {
    expect(normalizeText('第１条 　あ　い')).toBe('第1条あい');
    expect(normalizeText('山﨑')).toBe('山崎');
    expect(normalizeText(null)).toBe('');
  });
});

describe('expandNum', () => {
  it('枝番はハイフンにする', () => {
    expect(expandNum('121_2')).toEqual({ stems: ['121-2'], unexpandable: false });
  });
  it('範囲表記を1条ずつに展開する', () => {
    expect(expandNum('38:41').stems).toEqual(['38', '39', '40', '41']);
  });
  it('枝番を含む範囲は展開せず端を返す', () => {
    const r = expandNum('5_2:5_4');
    expect(r.unexpandable).toBe(true);
    expect(r.stems).toEqual(['5-2', '5-4']);
  });
});

describe('collectMainArticles', () => {
  it('削除条・範囲削除・ルビ除外・号の扱い', () => {
    const item = {
      tag: 'Item',
      attr: {},
      children: [
        { tag: 'ItemTitle', attr: {}, children: ['一'] },
        { tag: 'ItemSentence', attr: {}, children: ['号の本文'] },
      ],
    };
    const ruby = {
      tag: 'ParagraphSentence',
      attr: {},
      children: [
        {
          tag: 'Ruby',
          attr: {},
          children: ['漢字', { tag: 'Rt', attr: {}, children: ['かんじ'] }],
        },
        'です',
      ],
    };
    const lf = law([
      article('1', [para(1, '本文。', [item])]),
      article('2', [{ tag: 'Paragraph', attr: { Num: '1' }, children: [ruby] }]),
      article('3_2', [para(1, '枝番。')]),
      article('4:6', [para(1, '削除')]),
      article('7', [para(1, '削除')]),
    ]);
    const { articles } = collectMainArticles(lf);
    expect(articles.map((a) => a.stem)).toEqual(['1', '2', '3-2', '4', '5', '6', '7']);
    expect(articles.filter((a) => a.deleted).map((a) => a.stem)).toEqual(['4', '5', '6', '7']);
    expect(articles[0].text.plain).toBe('本文。');
    expect(articles[0].text.items).toBe('本文。一号の本文');
    expect(articles[1].text.plain).toBe('漢字です');
  });
});

describe('compareOriginal', () => {
  const a = collectMainArticles(law([article('1', [para(1, 'あいう。'), para(2, 'えお。')])]))
    .articles[0];
  it('項の分け方を無視して一致とみなす', () => {
    expect(compareOriginal(normalizeText('あいう。えお。'), a.text)).toBeNull();
  });
  it('項番号つきの流儀も許す（漢数字・算用数字）', () => {
    expect(compareOriginal(normalizeText('あいう。二えお。'), a.text)).toBeNull();
    expect(compareOriginal(normalizeText('あいう。2えお。'), a.text)).toBeNull();
  });
  it('食い違いは位置つきで返す', () => {
    const d = compareOriginal(normalizeText('あいX。えお。'), a.text);
    expect(d.position).toBe(2);
  });
});

describe('fieldFilled / emptyFields / classifyStem / toKanjiNumber', () => {
  it('空欄の判定', () => {
    expect(fieldFilled([])).toBe(false);
    expect(fieldFilled([' '])).toBe(false);
    expect(fieldFilled(['あ'])).toBe(true);
    expect(emptyFields({ originalText: ['a'], commentary: [], osakaText: ['b'] })).toEqual([
      'commentary',
      'commentaryOsaka',
    ]);
  });
  it('ファイル名の分類', () => {
    expect(classifyStem('121-2')).toBe('main');
    expect(classifyStem('suppl-r6-33-1')).toBe('suppl');
    expect(classifyStem('preamble')).toBe('preamble');
    expect(classifyStem('foo')).toBe('unknown');
  });
  it('漢数字', () => {
    expect([2, 10, 11, 20, 21].map(toKanjiNumber)).toEqual(['二', '十', '十一', '二十', '二十一']);
  });
});

describe('compareLaw', () => {
  const lf = law([
    article('1', [para(1, '甲。')]),
    article('2', [para(1, '乙。')]),
    article('3:4', [para(1, '削除')]),
  ]);
  const { articles } = collectMainArticles(lf);
  const full = (t) => ({
    originalText: [t],
    commentary: ['c'],
    osakaText: ['o'],
    commentaryOsaka: ['co'],
  });
  const del = { isDeleted: true, originalText: [], commentary: [] };

  it('完全一致なら問題なし', () => {
    const repo = new Map([
      ['1', full('甲。')],
      ['2', full('乙。')],
      ['3', del],
      ['4', del],
    ]);
    const r = compareLaw({ official: articles, supplUnits: [], repoFiles: repo });
    expect(failureCount(r)).toBe(0);
  });

  it('欠落・余分・差分・空き欄・削除状態の不一致を検出する', () => {
    const repo = new Map([
      ['1', { ...full('甲X。'), commentary: [] }],
      ['3', full('x')],
      ['9', full('余')],
      ['foo', full('y')],
    ]);
    const r = compareLaw({ official: articles, supplUnits: [], repoFiles: repo });
    expect(r.missing).toEqual(['2', '4']);
    expect(r.extra).toEqual(['9']);
    expect(r.unknownNames).toEqual(['foo']);
    expect(r.textDiffs.map((d) => d.stem)).toEqual(['1']);
    expect(r.emptyFields).toEqual([{ stem: '1', fields: ['commentary'] }]);
    expect(r.deletedMismatch).toEqual([{ stem: '3', official: true, repo: false }]);
    expect(failureCount(r)).toBeGreaterThan(0);
  });

  it('公式に条ごと無くても isDeleted: true の記録は許容し、そうでないものは余分にする', () => {
    const repo = new Map([
      ['1', full('甲')],
      ['9', { isDeleted: true }],
      ['9-2', full('余')],
    ]);
    const r = compareLaw({ official: articles, supplUnits: [], repoFiles: repo });
    expect(r.deletedRecords).toEqual(['9']);
    expect(r.extra).toEqual(['9-2']);
  });

  it('附則は内容で対応づけ、公式にあってリポに無いものは未収録として別枠に出す', () => {
    const sp = (amend, arts) => ({
      tag: 'SupplProvision',
      attr: { AmendLawNum: amend },
      children: arts,
    });
    const lf2 = law(
      [article('1', [para(1, '甲。')])],
      [
        sp('令和1年法律第1号', [
          article('1', [para(1, '附則一。')]),
          article('2', [para(1, '附則二。')]),
        ]),
      ]
    );
    const units = collectSupplUnits(lf2);
    expect(units).toHaveLength(2);
    const repo = new Map([
      ['1', full('甲。')],
      ['suppl-1', full('附則一。')],
    ]);
    const r = compareLaw({
      official: collectMainArticles(lf2).articles,
      supplUnits: units,
      repoFiles: repo,
    });
    expect(r.supplUnrecorded).toHaveLength(1);
    expect(r.supplDiffs).toHaveLength(0);
    expect(failureCount(r)).toBe(0); // 未収録は失敗にしない
    repo.set('suppl-2', full('附則に無い文。'));
    const r2 = compareLaw({
      official: collectMainArticles(lf2).articles,
      supplUnits: units,
      repoFiles: repo,
    });
    expect(r2.supplDiffs.map((d) => d.stem)).toEqual(['suppl-2']);
  });

  it('抄録で項が省かれた附則は、載っている項を含むリポの全文と一致とする', () => {
    const sp = (attr) => ({
      tag: 'SupplProvision',
      attr: { AmendLawNum: '令和1年法律第1号', ...attr },
      children: [article('3', [para(1, ''), para(4, '第四項。')])],
    });
    const run = (attr, original, stem = 'suppl-3') =>
      compareLaw({
        official: [],
        supplUnits: collectSupplUnits(law([], [sp(attr)])),
        repoFiles: new Map([[stem, full(original)]]),
      });
    expect(run({ Extract: 'true' }, '第一項。第四項。').supplDiffs).toHaveLength(0);
    expect(run({ Extract: 'true' }, '別の文。').supplDiffs).toHaveLength(1);
    expect(run({}, '第一項。第四項。').supplDiffs).toHaveLength(1);
    // 別の条の文を含むだけでは一致としない
    expect(run({ Extract: 'true' }, '第一項。第四項。', 'suppl-4').supplDiffs).toHaveLength(1);
    expect(run({ Extract: 'true' }, '第一項。第四項。', 'suppl-r7-39-3').supplDiffs).toHaveLength(
      0
    );
  });
});
