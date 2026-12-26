import { AnimatedContent } from '@/app/components/AnimatedContent';
import { getArticleLabel, getDisplayTitle, isPreamble } from '@/lib/utils';
import { sanitizeHtml } from '@/lib/sanitize';

interface ArticleHeaderProps {
  article: string | number;
  title: string;
  titleOsaka?: string;
  showOsaka: boolean;
}

export function ArticleHeader({ article, title, titleOsaka, showOsaka }: ArticleHeaderProps) {
  // 前文は公式の呼び名（title）を番号の位置に出し、見出しを重複させない
  const preamble = isPreamble(article);
  // title が条番号そのものなら重ねて出さない（前文は常に空）
  const displayTitle = getDisplayTitle(article, title);
  const displayTitleOsaka = getDisplayTitle(article, titleOsaka) || displayTitle;
  return (
    <header className="text-center mb-4">
      <AnimatedContent
        showOsaka={showOsaka}
        originalContent={
          <h1 className="text-2xl font-bold mb-6">
            <span className="text-[#E94E77] mr-3">{getArticleLabel(article, title)}</span>
            {displayTitle && (
              <span
                className="text-gray-800"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(displayTitle) }}
              />
            )}
          </h1>
        }
        osakaContent={
          <h1 className="text-2xl font-bold mb-6">
            <span className="text-[#E94E77] mr-3">
              {getArticleLabel(article, preamble ? titleOsaka || title : title)}
            </span>
            {displayTitleOsaka && <span className="text-gray-800">{displayTitleOsaka}</span>}
          </h1>
        }
      />
    </header>
  );
}
