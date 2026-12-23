import { AnimatedContent } from '@/app/components/AnimatedContent';
import { getArticleLabel, isPreamble } from '@/lib/utils';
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
  return (
    <header className="text-center mb-4">
      <AnimatedContent
        showOsaka={showOsaka}
        originalContent={
          <h1 className="text-2xl font-bold mb-6">
            <span className="text-[#E94E77] mr-3">{getArticleLabel(article, title)}</span>
            {!preamble && (
              <span
                className="text-gray-800"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(title) }}
              />
            )}
          </h1>
        }
        osakaContent={
          <h1 className="text-2xl font-bold mb-6">
            <span className="text-[#E94E77] mr-3">
              {getArticleLabel(article, preamble ? titleOsaka || title : title)}
            </span>
            {!preamble && <span className="text-gray-800">{titleOsaka || title}</span>}
          </h1>
        }
      />
    </header>
  );
}
