import { describe, it, expect } from 'vitest';
import {
  extractFirstParagraphFromHead,
  navExcerptFromHead,
  getArticleSortKey,
  getExcerpt,
  formatArticleNumber,
  getDisplayTitle,
  getArticleLabel,
  getSupplementarySectionLabel,
} from '@/lib/utils';

describe('extractFirstParagraphFromHead', () => {
  it('正常な JSON 配列文字列から先頭段落を返す', () => {
    const json = JSON.stringify(['第一条　この憲法は最高法規である。']);
    expect(extractFirstParagraphFromHead(json)).toBe('第一条　この憲法は最高法規である。');
  });

  it('複数要素の場合は最初の要素のみを返す', () => {
    const json = JSON.stringify(['A', 'B']);
    expect(extractFirstParagraphFromHead(json)).toBe('A');
  });

  it('substr で切断された断片でも例外を出さず接頭辞を復元する', () => {
    const full = JSON.stringify(['とても長い第一段落のテキストがここに続いていきます']);
    // 閉じ `"` まで到達しない長さで切る（先頭から途中まで）
    const head = full.slice(0, 12);
    let result: string;
    expect(() => {
      result = extractFirstParagraphFromHead(head);
    }).not.toThrow();
    const complete = extractFirstParagraphFromHead(full);
    result = extractFirstParagraphFromHead(head);
    // 復元結果は完全版の接頭辞になっている
    expect(complete.startsWith(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it('エスケープ \\" を " に復元する', () => {
    // JSON: ["a\"b"]  ->  a"b
    const head = '["a\\"b"]';
    expect(extractFirstParagraphFromHead(head)).toBe('a"b');
  });

  it('エスケープ \\\\ を \\ に復元する', () => {
    const json = JSON.stringify(['a\\b']);
    expect(extractFirstParagraphFromHead(json)).toBe('a\\b');
  });

  it('改行 \\n とタブ \\t を制御文字に復元する', () => {
    const json = JSON.stringify(['a\nb\tc']);
    expect(extractFirstParagraphFromHead(json)).toBe('a\nb\tc');
  });

  it('\\uXXXX を対応文字に復元する（\\u0041 -> A）', () => {
    const head = '["\\u0041BC"]';
    expect(extractFirstParagraphFromHead(head)).toBe('ABC');
  });

  it('閉じ引用直前が偶数連バックスラッシュなら正しく終端し第二要素を飲み込まない', () => {
    // JSON: ["ab\\"]  ->  第一要素は "ab\"（バックスラッシュで終わる）。
    // 偶数連（\\\\ = 2個）の後の " が真の終端。
    const head = '["ab\\\\"]';
    // JSON.parse 等価性で確認
    expect(JSON.parse(head)[0]).toBe('ab\\');
    expect(extractFirstParagraphFromHead(head)).toBe('ab\\');
  });

  it('閉じ引用直前が偶数連バックスラッシュでも第二要素を飲み込まない（複数要素）', () => {
    const head = '["ab\\\\","second"]';
    expect(JSON.parse(head)[0]).toBe('ab\\');
    expect(extractFirstParagraphFromHead(head)).toBe('ab\\');
  });

  it('null / undefined / 空文字 / [] / [ ] / 非配列文字列はすべて空文字を返す', () => {
    expect(extractFirstParagraphFromHead(null)).toBe('');
    expect(extractFirstParagraphFromHead(undefined)).toBe('');
    expect(extractFirstParagraphFromHead('')).toBe('');
    expect(extractFirstParagraphFromHead('[]')).toBe('');
    expect(extractFirstParagraphFromHead('[ ]')).toBe('');
    expect(extractFirstParagraphFromHead('foo')).toBe('');
  });

  describe('JSON.parse(json)[0] との等価性（切断していない有効入力）', () => {
    const cases: string[][] = [
      ['シンプルな段落'],
      ['バックスラッシュ\\を含む'],
      ['タブ\tと改行\nを含む'],
      ['引用符"を含む'],
      ['非ASCII：αβγ漢字😀'],
      ['複数要素の先頭', '二番目', '三番目'],
      ['制御文字\r\b\fを含む'],
      ['ユニコードエスケープ対象éあ'],
    ];

    for (const arr of cases) {
      it(`${JSON.stringify(arr).slice(0, 30)} ...`, () => {
        const json = JSON.stringify(arr);
        expect(extractFirstParagraphFromHead(json)).toBe(JSON.parse(json)[0]);
      });
    }
  });
});

describe('getArticleSortKey', () => {
  it('数値条文は数値昇順になるキーを返す（1 < 2 < 10）', () => {
    const k1 = getArticleSortKey('1');
    const k2 = getArticleSortKey('2');
    const k10 = getArticleSortKey('10');
    expect(k1).toBeLessThan(k2);
    expect(k2).toBeLessThan(k10);
    expect(k1).toBe(1);
    expect(k2).toBe(2);
    expect(k10).toBe(10);
  });

  it('枝番 1-2 は 1 と 2 の間に入る', () => {
    const k1 = getArticleSortKey('1');
    const branch = getArticleSortKey('1-2');
    const k2 = getArticleSortKey('2');
    expect(k1).toBeLessThan(branch);
    expect(branch).toBeLessThan(k2);
  });

  it('附則 suppl-1・改正 amend-1 は通常条文より大きいキー（末尾側）', () => {
    const normal = getArticleSortKey('999');
    const suppl = getArticleSortKey('suppl-1');
    const amend = getArticleSortKey('amend-1');
    expect(suppl).toBeGreaterThan(normal);
    expect(amend).toBeGreaterThan(normal);
    // suppl は amend より前
    expect(suppl).toBeLessThan(amend);
    expect(suppl).toBe(100001);
    expect(amend).toBe(200001);
  });

  it('規則 kisoku-1 は通常条文より大きく、附則 suppl-1 より小さいキー（本文の直後・附則の手前）', () => {
    const normal = getArticleSortKey('999');
    const kisoku = getArticleSortKey('kisoku-1');
    const suppl = getArticleSortKey('suppl-1');
    expect(kisoku).toBeGreaterThan(normal);
    expect(kisoku).toBeLessThan(suppl);
    expect(kisoku).toBe(50001);
  });

  it('経過規定 keika-1 は通常条文・規則 kisoku-1 より大きく、附則 suppl-1 より小さいキー（規則の直後・附則の手前）', () => {
    const normal = getArticleSortKey('999');
    const kisoku = getArticleSortKey('kisoku-1');
    const keika = getArticleSortKey('keika-1');
    const suppl = getArticleSortKey('suppl-1');
    expect(keika).toBeGreaterThan(normal);
    expect(keika).toBeGreaterThan(kisoku);
    expect(keika).toBeLessThan(suppl);
    expect(keika).toBe(75001);
  });

  it('非数値・不正入力で NaN を返さない', () => {
    const k = getArticleSortKey('foo');
    expect(Number.isNaN(k)).toBe(false);
    expect(k).toBe(999999);
    expect(Number.isNaN(getArticleSortKey(''))).toBe(false);
  });
});

describe('getExcerpt', () => {
  it('maxLength（既定50）以下はそのまま返す', () => {
    expect(getExcerpt('短いテキスト')).toBe('短いテキスト');
  });

  it('maxLength を超過したら slice(0, max) + "..." を返す', () => {
    const text = 'a'.repeat(60);
    const result = getExcerpt(text);
    expect(result).toBe('a'.repeat(50) + '...');
    expect(result.length).toBe(53);
  });

  it('明示した maxLength を尊重する', () => {
    expect(getExcerpt('abcdefghij', 5)).toBe('abcde...');
  });

  it('HTML タグを除去する', () => {
    expect(getExcerpt('<p>本文</p>')).toBe('本文');
  });

  it('連続空白を単一スペースに正規化する', () => {
    expect(getExcerpt('a   b\t\nc')).toBe('a b c');
  });

  it('空文字入力は空文字を返す', () => {
    expect(getExcerpt('')).toBe('');
  });
});

describe('navExcerptFromHead', () => {
  it('12文字以内の先頭段落はそのまま返す', () => {
    const head = JSON.stringify(['短い条文']);
    expect(navExcerptFromHead(head)).toBe('短い条文');
  });

  it('ちょうど12文字の先頭段落は切らずにそのまま返す', () => {
    const text = 'あいうえおかきくけこさし'; // 12文字
    expect(text.length).toBe(12);
    expect(navExcerptFromHead(JSON.stringify([text]))).toBe(text);
  });

  it('12文字超は slice(0,12) + "..." に切る（13文字→末尾..., 長さ15）', () => {
    const text = 'あいうえおかきくけこさしす'; // 13文字
    expect(text.length).toBe(13);
    const result = navExcerptFromHead(JSON.stringify([text]));
    expect(result).toBe('あいうえおかきくけこさし' + '...');
    expect(result.endsWith('...')).toBe(true);
    expect(result.length).toBe(15);
  });

  it('明示した maxLength を尊重する（maxLength=5）', () => {
    const head = JSON.stringify(['abcdefgh']);
    expect(navExcerptFromHead(head, 5)).toBe('abcde...');
  });

  it('段落内の改行・タブ・連続空白は単一スペースに正規化してから切る', () => {
    const head = JSON.stringify(['あ\nい\tう  え']);
    expect(navExcerptFromHead(head)).toBe('あ い う え');
  });

  it('null / undefined / 空文字 / [] / [ ] / 非配列文字列はすべて空文字を返す', () => {
    expect(navExcerptFromHead(null)).toBe('');
    expect(navExcerptFromHead(undefined)).toBe('');
    expect(navExcerptFromHead('')).toBe('');
    expect(navExcerptFromHead('[]')).toBe('');
    expect(navExcerptFromHead('[ ]')).toBe('');
    expect(navExcerptFromHead('foo')).toBe('');
  });

  it('空白のみの先頭段落は空文字を返す（trim後に空）', () => {
    expect(navExcerptFromHead('["   "]')).toBe('');
    expect(navExcerptFromHead('["\\n\\t "]')).toBe('');
  });

  it('HTMLタグを除去してから抜粋する（一覧・eeyanと整合）', () => {
    expect(navExcerptFromHead('["<b>太字</b>条文の本文"]')).toBe('太字条文の本文');
    // タグ除去後に12字超なら切り詰め
    expect(navExcerptFromHead('["<span>あいうえおかきくけこさしすせそ</span>"]')).toBe(
      'あいうえおかきくけこさし...'
    );
  });

  it('substr で切断された断片（閉じ " に届かない長い head）でも例外なく抜粋を返す', () => {
    const full = JSON.stringify([
      'とても長い第一段落のテキストがここに続いていきます、まだまだ終わりません',
    ]);
    const head = full.slice(0, 20); // 閉じ引用まで到達しない長さで切る
    let result: string;
    expect(() => {
      result = navExcerptFromHead(head);
    }).not.toThrow();
    result = navExcerptFromHead(head);
    expect(result).toBe('とても長い第一段落のテキ...');
    expect(result.length).toBe(15);
    // 切断していない完全版と接頭辞関係になっている
    const complete = extractFirstParagraphFromHead(full).replace(/\s+/g, ' ').trim();
    expect(complete.startsWith(result.slice(0, 12))).toBe(true);
  });
});

describe('formatArticleNumber', () => {
  it('数値（number型）は 第N条', () => {
    expect(formatArticleNumber(5)).toBe('第5条');
  });

  it('通常番号（string）は 第N条', () => {
    expect(formatArticleNumber('1')).toBe('第1条');
  });

  it('枝番は 第N条のM', () => {
    expect(formatArticleNumber('1-2')).toBe('第1条の2');
  });

  it('附則は 附則第N条', () => {
    expect(formatArticleNumber('suppl-1')).toBe('附則第1条');
  });

  it('改正は 修正第N条', () => {
    expect(formatArticleNumber('amend-1')).toBe('修正第1条');
  });

  it('規則は 規則第N条', () => {
    expect(formatArticleNumber('kisoku-1')).toBe('規則第1条');
  });

  it('経過規定は 経過規定第N条', () => {
    expect(formatArticleNumber('keika-1')).toBe('経過規定第1条');
  });
});

describe('getDisplayTitle', () => {
  it.each([
    ['109', '第109条'],
    ['100', '第一百条'],
    ['101', '第一百零一条'],
    ['10-2', '第十条の二'],
    ['13-2', '第13条の2'],
    ['5', '第五條'],
    ['1', 'Art 1'],
    ['143h', 'Art 143h'],
    ['143h', '第143h条'],
    ['1', 'Article 1'],
    ['4', 'Article. IV.'],
    ['amend-14', 'AMENDMENT XIV'],
    ['amend-9', 'Amendment IX'],
    ['amend-3', '修正第3条'],
    ['kisoku-10', '規則第10条'],
    ['keika-1', '経過規定第1条'],
  ])('条番号だけの title は出さない: %s %s', (article, title) => {
    expect(getDisplayTitle(article, title)).toBe('');
  });

  it.each([
    ['1', '第1条 誣告の罪', '誣告の罪'],
    ['1', '第1条\u3000誣告の罪', '誣告の罪'],
    ['1', '規則1\u3000オリンピック・ムーブメント', 'オリンピック・ムーブメント'],
  ])('先頭の条番号を除いて残りを出す: %s %s', (article, title, expected) => {
    expect(getDisplayTitle(article, title)).toBe(expected);
  });

  it.each([
    ['suppl-h16-62-2', '第一条の規定による刑事訴訟法の一部改正に伴う経過措置'],
    ['127', '危険作って電車とか船が転覆したら第126条と同じ罪'],
    ['297', '第二節の規定の適用の制限'],
    ['197-2', '第三者供賄'],
    ['298', '第二節の規定の適用からの選択的除外'],
    ['24-2', '第四章のA\u3000各部門の作業の方法'],
    ['1', '第2条'],
    ['1', '<ruby>和<rt>わ</rt></ruby>を以て'],
  ])('話題名や別の番号はそのまま: %s %s', (article, title) => {
    expect(getDisplayTitle(article, title)).toBe(title);
  });

  it('前文と空の title は空文字', () => {
    expect(getDisplayTitle('preamble', '序言')).toBe('');
    expect(getDisplayTitle('1', undefined)).toBe('');
  });
});

describe('独自の呼び方を持つ title', () => {
  it.each([
    ['1', '規則1\u3000オリンピック・ムーブメント', '規則1', 'オリンピック・ムーブメント'],
    ['kisoku-2', '規則2\u3000付属細則', '規則2付属細則', ''],
    ['kisoku-20', '規則20\u3000付属細則', '規則20付属細則', ''],
    ['20', '規則20\u3000会長', '規則20', '会長'],
    ['kisoku-7', '規則7～14\u3000付属細則', '規則7～14付属細則', ''],
    ['kisoku-27', '規則27、28\u3000付属細則', '規則27、28付属細則', ''],
    ['1', '第1決議', '第1決議', ''],
    ['3', '第3令', '第3令', ''],
    ['10', 'D. 10', 'D. 10', ''],
  ])('表示名に使い、番号を重ねない: %s %s', (article, title, label, rest) => {
    expect(getArticleLabel(article, title)).toBe(label);
    expect(getDisplayTitle(article, title)).toBe(rest);
  });

  it.each([
    ['kisoku-8', '規則7～14\u3000付属細則', '規則第8条'],
    ['2', '第1決議', '第2条'],
    ['kisoku-1', '規則第1条', '規則第1条'],
  ])('番号が合わない・範囲の title は表示名を変えない: %s %s', (article, title, label) => {
    expect(getArticleLabel(article, title)).toBe(label);
  });
});

describe('条約の本則外の部分（suppl-N）', () => {
  it.each([
    ['suppl-1', '前文', '前文', ''],
    ['suppl-2', '署名', '署名', ''],
    ['suppl-2', '条約の署名', '条約の署名', ''],
    ['suppl-3', '付表', '付表', ''],
    ['suppl-4', '交換公文（合衆国側書簡）', '交換公文（合衆国側書簡）', ''],
    ['suppl-3', '附属書I 高度回遊性の種', '附属書I', '高度回遊性の種'],
    ['suppl-4', '附属書II 第1条', '附属書II 第1条', ''],
    ['suppl-103', '附属書VII 第1条 手続の開始', '附属書VII 第1条', '手続の開始'],
    ['suppl-1', '断片X ナツメヤシでの返済', '断片X', 'ナツメヤシでの返済'],
    ['suppl-3', '断片Z', '断片Z', ''],
    ['suppl-4', '結文', '結文', ''],
  ])('%s「%s」は名前で表示し番号を重ねない', (article, title, label, rest) => {
    expect(getArticleLabel(article, title)).toBe(label);
    expect(getDisplayTitle(article, title)).toBe(rest);
  });

  it.each([
    ['suppl-1', '施行期日', '附則第1条'],
    ['suppl-2', '', '附則第2条'],
    ['suppl-3', '署名に関する経過措置', '附則第3条'],
    ['suppl-4', '附属書の改正に伴う経過措置', '附則第4条'],
    ['suppl-5', '断片の取扱い', '附則第5条'],
    ['suppl-6', '結文の削除', '附則第6条'],
    ['suppl-r6-33-1', '前文', '附則（令和6年法律第33号）第1条'],
  ])('%s「%s」は附則のまま', (article, title, label) => {
    expect(getArticleLabel(article, title)).toBe(label);
    expect(getDisplayTitle(article, title)).toBe(title);
  });

  const rows = (...titles: string[]) =>
    titles.map((title, i) => ({ article: `suppl-${i + 1}`, title }));

  it('区分の見出しは含まれる種類を並べる', () => {
    expect(getSupplementarySectionLabel(rows('前文', '条約の署名'))).toBe('前文・署名');
    expect(getSupplementarySectionLabel(rows('前文', '署名', '附属書I 種', '附属書II 第1条'))).toBe(
      '前文・署名・附属書'
    );
    expect(
      getSupplementarySectionLabel(rows('前文', '署名', '付表', '交換公文（日本側書簡）'))
    ).toBe('前文・署名・付表・交換公文');
    expect(getSupplementarySectionLabel(rows('断片X 返済', '断片Y 明け渡し', '結文'))).toBe(
      '断片・結文'
    );
  });

  it('国内法の附則や空の区分は「附則」', () => {
    expect(getSupplementarySectionLabel(rows('施行期日', ''))).toBe('附則');
    expect(getSupplementarySectionLabel(rows('前文', '施行期日'))).toBe('附則');
    expect(getSupplementarySectionLabel([])).toBe('附則');
  });
});

describe('条約の本則外の部分: 境界の入力', () => {
  const rows = (...items: [string, string | null][]) =>
    items.map(([article, title]) => ({ article, title }));

  it('区分の見出しの並びは入力順によらない', () => {
    expect(
      getSupplementarySectionLabel(
        rows(
          ['suppl-5', '交換公文（日本側書簡）'],
          ['suppl-4', '付表'],
          ['suppl-3', '附属書I 種'],
          ['suppl-2', '署名'],
          ['suppl-1', '前文']
        )
      )
    ).toBe('前文・署名・附属書・付表・交換公文');
    expect(
      getSupplementarySectionLabel(
        rows(['suppl-1', '附属書II 第1条'], ['suppl-2', '前文'], ['suppl-3', '附属書II 第2条'])
      )
    ).toBe('前文・附属書');
  });

  it.each(['suppl-r6-33-1', 'amend-1'])('%s が混ざると「附則」', (article) => {
    expect(getSupplementarySectionLabel(rows(['suppl-1', '前文'], [article, '署名']))).toBe('附則');
  });

  it.each([
    ['附属書', '附属書', ''],
    ['附属書　見出し', '附属書', '見出し'],
    ['附属書I　見出し', '附属書I', '見出し'],
    ['附属書II　第1条　見出し', '附属書II　第1条', '見出し'],
  ])('「%s」は附属書として扱う', (title, label, rest) => {
    expect(getArticleLabel('suppl-1', title)).toBe(label);
    expect(getDisplayTitle('suppl-1', title)).toBe(rest);
    expect(getSupplementarySectionLabel(rows(['suppl-1', title]))).toBe('附属書');
  });

  it('title が null なら附則のまま', () => {
    expect(getArticleLabel('suppl-1', null)).toBe('附則第1条');
    expect(getDisplayTitle('suppl-1', null)).toBe('');
    expect(getSupplementarySectionLabel(rows(['suppl-1', null]))).toBe('附則');
    expect(getSupplementarySectionLabel(rows(['suppl-1', '前文'], ['suppl-2', null]))).toBe('附則');
  });
});
