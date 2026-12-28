import { z } from 'zod';

// キーは条文ファイル名（<article>.yaml）。通常の条 '3'、枝番 '3-2'・'12a'、修正条項 'amend-1'
export const FamousArticlesSchema = z.record(
  z
    .string()
    .regex(
      /^(amend-)?\d+[a-z]?(-\d+)*$/,
      "記事番号は '3'・'3-2'・'12a'・'amend-1' の形式である必要があります"
    ),
  z.string().min(1, '記事タイトルは必須です')
);

export type FamousArticles = z.infer<typeof FamousArticlesSchema>;
