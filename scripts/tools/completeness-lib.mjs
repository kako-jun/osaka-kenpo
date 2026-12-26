/**
 * completeness-lib.mjs — check-completeness.mjs が使う純関数群
 *
 * e-Gov 法令API v2 の law_full_text（{tag, attr, children} の木）から現行の条を取り出し、
 * リポの条ファイルと突き合わせるための関数。通信・ファイル読み込みは含まない。
 */

// 字体の揺れ（NFKC で畳まれないもの）。観測した揺れだけを足す。
const VARIANT_MAP = {
  﨑: '崎',
  邊: '辺',
  條: '条',
  '㈱': '株',
};

/** 比較用の正規化: NFKC・全空白の除去・字体の揺れの統一 */
export function normalizeText(s) {
  if (s == null) return '';
  let t = String(s).normalize('NFKC').replace(/\s+/g, '');
  t = t.replace(/[﨑邊條㈱]/g, (c) => VARIANT_MAP[c] ?? c);
  return t;
}

/** 木のテキストを連結する。Rt（ルビの読み）は除く */
export function nodeText(node, skipTags = []) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (node.tag === 'Rt' || skipTags.includes(node.tag)) return '';
  return (node.children || []).map((c) => nodeText(c, skipTags)).join('');
}

/**
 * 条（Article）または条なし附則の項の並びから、項ごとのテキストを取り出す。
 * mode 'plain': ParagraphSentence のみ（号を含めない。リポの慣行）
 * mode 'items': 号・細分も含める
 */
export function paragraphTexts(articleNode, mode = 'plain') {
  const out = [];
  for (const p of articleNode.children || []) {
    if (typeof p === 'string' || p.tag !== 'Paragraph') continue;
    if (mode === 'plain') {
      const parts = (p.children || []).filter((c) => c.tag === 'ParagraphSentence');
      out.push(parts.map((c) => nodeText(c)).join(''));
    } else {
      out.push(nodeText(p, ['ParagraphNum', 'ParagraphCaption']));
    }
  }
  return out;
}

const KANJI_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 1〜99 の漢数字（憲法の項番号「二」等に対応） */
export function toKanjiNumber(n) {
  if (n < 10) return KANJI_DIGITS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens === 1 ? '' : KANJI_DIGITS[tens]}十${KANJI_DIGITS[ones]}`;
}

/**
 * 条のテキスト全体（項の分け方を無視して連結・正規化）。
 * リポは項番号を本文に含める流儀（憲法=漢数字「二」、AI推進法=算用数字「2」）が混在するため、
 * 第2項以降の頭に項番号を足した版も用意し、どれかと一致すれば本文一致とみなす。
 */
export function articleTextVariants(articleNode) {
  const build = (mode, numberStyle) =>
    normalizeText(
      paragraphTexts(articleNode, mode)
        .map((t, i) => {
          if (i === 0 || !numberStyle) return t;
          return (numberStyle === 'kanji' ? toKanjiNumber(i + 1) : String(i + 1)) + t;
        })
        .join('')
    );
  return {
    plain: build('plain', null),
    items: build('items', null),
    plainNumKanji: build('plain', 'kanji'),
    plainNumArabic: build('plain', 'arabic'),
    itemsNumKanji: build('items', 'kanji'),
    itemsNumArabic: build('items', 'arabic'),
  };
}

/** 「削除」だけの条か（『第◯条　削除』）。（削除）の括弧つき表記も許す */
export function isDeletedArticleNode(articleNode) {
  const t = normalizeText(paragraphTexts(articleNode, 'items').join(''));
  return /^[（(]?削除[）)]?$/.test(t);
}

/**
 * e-Gov の Article の Num 属性をリポのファイル名の stem へ展開する。
 *   "121_2"  -> ["121-2"]
 *   "38:84"  -> ["38","39",...,"84"]（範囲表記）
 * 範囲の端が枝番を含む等で展開できないときは、端の2つを返し unexpandable を true にする。
 */
export function expandNum(num) {
  const s = String(num);
  if (s.includes(':')) {
    const [a, b] = s.split(':');
    if (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) <= Number(b)) {
      const out = [];
      for (let i = Number(a); i <= Number(b); i++) out.push(String(i));
      return { stems: out, unexpandable: false };
    }
    return { stems: [a.replace(/_/g, '-'), b.replace(/_/g, '-')], unexpandable: true };
  }
  return { stems: [s.replace(/_/g, '-')], unexpandable: false };
}

/** 本則の条を集める。{stem, deleted, text:{plain,items}, num}[] と展開不能の Num を返す */
export function collectMainArticles(lawFullText) {
  const body = (lawFullText.children || []).find((c) => c.tag === 'LawBody');
  const result = { articles: [], unexpandable: [], duplicates: [] };
  if (!body) return result;
  const seen = new Set();
  const walk = (n) => {
    if (typeof n === 'string') return;
    if (n.tag === 'Article') {
      const deleted = isDeletedArticleNode(n);
      const { stems, unexpandable } = expandNum(n.attr.Num);
      if (unexpandable) result.unexpandable.push(n.attr.Num);
      const text = deleted ? articleTextVariants({ children: [] }) : articleTextVariants(n);
      for (const stem of stems) {
        if (seen.has(stem)) result.duplicates.push(stem);
        seen.add(stem);
        result.articles.push({ stem, deleted, text, num: n.attr.Num });
      }
      return;
    }
    (n.children || []).forEach(walk);
  };
  for (const mp of body.children.filter((c) => c.tag === 'MainProvision')) walk(mp);
  return result;
}

/**
 * 附則の単位を集める（条があれば条ごと、条なし附則は SupplProvision 全体で1単位）。
 * label は「改正法の番号 + 条」。
 * excerpt は抄録（Extract）で本文が省かれた項がある単位。公式の本文は一部しかない。
 */
export function collectSupplUnits(lawFullText) {
  const body = (lawFullText.children || []).find((c) => c.tag === 'LawBody');
  const units = [];
  if (!body) return units;
  const provs = body.children.filter((c) => c.tag === 'SupplProvision');
  provs.forEach((sp, idx) => {
    const amend = sp.attr?.AmendLawNum || '制定時';
    const arts = (sp.children || []).filter((c) => typeof c !== 'string' && c.tag === 'Article');
    if (arts.length) {
      for (const a of arts) {
        units.push({
          label: `${amend} 第${a.attr.Num}条`.replace(/_/g, '-'),
          article: a.attr.Num.replace(/_/g, '-'),
          deleted: isDeletedArticleNode(a),
          text: articleTextVariants(a),
          excerpt: sp.attr?.Extract === 'true' && paragraphTexts(a).some((t) => !t),
          provision: idx,
        });
      }
    } else {
      units.push({
        label: `${amend} （条なし）`,
        deleted: false,
        text: articleTextVariants(sp),
        provision: idx,
      });
    }
  });
  return units;
}

/** リポのファイル名 stem を分類する */
export function classifyStem(stem) {
  if (/^\d+(-\d+)*$/.test(stem)) return 'main';
  if (/^suppl-/.test(stem)) return 'suppl';
  if (stem === 'preamble') return 'preamble';
  return 'unknown';
}

/** stem の自然順ソート */
export function compareStems(a, b) {
  const pa = a.split('-');
  const pb = b.split('-');
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = parseInt(pa[i], 10);
    const nb = parseInt(pb[i], 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    if (pa[i] !== pb[i]) return String(pa[i] ?? '').localeCompare(String(pb[i] ?? ''));
  }
  return 0;
}

/** 欄が埋まっているか（配列で、空でない文字列が1つ以上） */
export function fieldFilled(value) {
  if (!Array.isArray(value)) return typeof value === 'string' && value.trim() !== '';
  return value.some((v) => typeof v === 'string' && v.trim() !== '');
}

export const FIELDS = ['originalText', 'commentary', 'osakaText', 'commentaryOsaka'];

/** 現行条の空き欄の一覧 */
export function emptyFields(data) {
  return FIELDS.filter((f) => !fieldFilled(data?.[f]));
}

/** リポの originalText を正規化した連結 */
export function repoOriginalNormalized(data) {
  const v = data?.originalText;
  const arr = Array.isArray(v) ? v : v ? [v] : [];
  return normalizeText(arr.join(''));
}

/**
 * 本文の一致判定。公式は 号なし(plain)・号あり(items) のどちらかと一致すればよい。
 * 差分があれば、最初に食い違う位置と前後の抜粋を返す。
 */
export function compareOriginal(repoNorm, official) {
  if (Object.values(official).includes(repoNorm)) return null;
  const ref = official.plain;
  let i = 0;
  while (i < repoNorm.length && i < ref.length && repoNorm[i] === ref[i]) i++;
  return {
    position: i,
    repo: repoNorm.slice(Math.max(0, i - 8), i + 20),
    official: ref.slice(Math.max(0, i - 8), i + 20),
    repoLength: repoNorm.length,
    officialLength: ref.length,
  };
}

/**
 * 1法律の突き合わせ。
 * official: collectMainArticles の articles / units: collectSupplUnits の結果
 * repoFiles: Map<stem, data>（メタデータは含めない）
 */
export function compareLaw({ official, supplUnits, repoFiles }) {
  const officialMap = new Map(official.map((a) => [a.stem, a]));
  const res = {
    officialCount: official.length,
    officialDeleted: official.filter((a) => a.deleted).length,
    repoCount: repoFiles.size,
    missing: [],
    extra: [],
    deletedRecords: [],
    unknownNames: [],
    textDiffs: [],
    deletedMismatch: [],
    emptyFields: [],
    supplRepoCount: 0,
    supplDiffs: [],
    supplUnrecorded: [],
    supplOfficialCount: supplUnits.filter((u) => !u.deleted).length,
  };

  // a. 欠落・余分
  for (const a of official) if (!repoFiles.has(a.stem)) res.missing.push(a.stem);
  for (const stem of repoFiles.keys()) {
    const kind = classifyStem(stem);
    if (kind === 'main' && !officialMap.has(stem)) {
      // 公式の本則に条ごと存在しなくても、リポ側が isDeleted: true の記録なら許容（別枠で数える）
      if (repoFiles.get(stem)?.isDeleted === true) res.deletedRecords.push(stem);
      else res.extra.push(stem);
    }
    if (kind === 'unknown') res.unknownNames.push(stem);
  }

  // b・c
  for (const [stem, data] of repoFiles) {
    const kind = classifyStem(stem);
    if (kind === 'main') {
      const off = officialMap.get(stem);
      if (!off) continue;
      const repoDeleted = data?.isDeleted === true;
      if (off.deleted !== repoDeleted) {
        res.deletedMismatch.push({ stem, official: off.deleted, repo: repoDeleted });
        continue;
      }
      if (off.deleted) continue;
      const diff = compareOriginal(repoOriginalNormalized(data), off.text);
      if (diff) res.textDiffs.push({ stem, ...diff });
      const empties = emptyFields(data);
      if (empties.length) res.emptyFields.push({ stem, fields: empties });
    } else if (kind === 'suppl') {
      res.supplRepoCount++;
      if (data?.isDeleted === true) continue;
      const empties = emptyFields(data);
      if (empties.length) res.emptyFields.push({ stem, fields: empties });
    }
  }

  // d. 附則（内容で対応づける）
  const matched = new Set();
  for (const [stem, data] of repoFiles) {
    if (classifyStem(stem) !== 'suppl' || data?.isDeleted === true) continue;
    const norm = repoOriginalNormalized(data);
    const idx = supplUnits.findIndex(
      (u, i) => !u.deleted && Object.values(u.text).includes(norm) && !matched.has(i)
    );
    // 同文の附則が複数あるときは未対応のものから順に割り当てる。足りなければ対応済みでも一致とみなす
    let idxAny =
      idx >= 0
        ? idx
        : supplUnits.findIndex((u) => !u.deleted && Object.values(u.text).includes(norm));
    // 抄録で項が省かれた附則は、同じ条番号の単位に限り、公式に載っている分をリポが含んでいれば一致とする
    // （省かれた項は検査できない）
    if (idxAny < 0) {
      // suppl-3 → 3、suppl-r7-39-3 → 3
      const articleNo = stem.replace(/^suppl-(?:[mtshr]\d+-\d+-)?/, '');
      idxAny = supplUnits.findIndex(
        (u) =>
          !u.deleted &&
          u.excerpt &&
          u.article === articleNo &&
          Object.values(u.text).some((t) => t && norm.includes(t))
      );
    }
    if (idxAny >= 0) matched.add(idxAny);
    else res.supplDiffs.push({ stem, repoLength: norm.length });
  }
  supplUnits.forEach((u, i) => {
    if (!u.deleted && !matched.has(i)) res.supplUnrecorded.push(u.label);
  });

  return res;
}

/** 失敗件数（非0終了の判定に使う）。附則の未収録は含めない */
export function failureCount(res) {
  return (
    res.missing.length +
    res.extra.length +
    res.unknownNames.length +
    res.textDiffs.length +
    res.deletedMismatch.length +
    res.supplDiffs.length +
    res.emptyFields.length
  );
}
