import { AnimatedContent } from '@/app/components/AnimatedContent';
import { SpeakerButton } from '@/components/SpeakerButton';
import { LikeButton } from '@/app/components/LikeButton';
import { ShareButton } from '@/app/components/ShareButton';
import { ArticleViewCounter } from '@/app/components/ArticleViewCounter';
import { LightBulbIcon } from '@/components/icons';
import { highlightKeywords } from '@/lib/text_highlight';

interface CommentarySectionProps {
  commentary: string[];
  commentaryOsaka?: string[];
  showOsaka: boolean;
  onToggleView: () => void;
  articleId: string;
  lawCategory: string;
  law: string;
}

export function CommentarySection({
  commentary,
  commentaryOsaka,
  showOsaka,
  onToggleView,
  articleId,
  lawCategory,
  law,
}: CommentarySectionProps) {
  return (
    <div
      className="bg-white rounded-lg shadow-[0_0_20px_rgba(0,0,0,0.08)] p-6 pt-8 border-2 border-red-400 relative cursor-pointer select-none"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        onToggleView();
      }}
      title="クリックまたはスペースキーで表示を切り替え"
    >
      <div className="absolute -top-4 left-6 bg-red-500 rounded-full px-4 py-1.5 flex items-center gap-2">
        <LightBulbIcon />
        <span className="text-white text-sm font-bold">ワンポイント解説</span>
      </div>

      <div className="p-4 pt-2 pb-6">
        <AnimatedContent
          showOsaka={showOsaka}
          originalContent={
            <div className="leading-relaxed">
              <div className="text-gray-700">
                {commentary.map((paragraph, index) => (
                  <p key={index} className="mb-3">
                    {paragraph}
                  </p>
                ))}
              </div>
            </div>
          }
          osakaContent={
            <div className="leading-relaxed">
              <div className="text-gray-700" style={{ color: 'var(--primary-color)' }}>
                {(commentaryOsaka || commentary).map((paragraph, index) => (
                  <p key={index} className="mb-3">
                    {highlightKeywords(paragraph)}
                  </p>
                ))}
              </div>
            </div>
          }
        />
        {/* スピーカーボタン: 本文の下の行に右寄せ（原文セクションと同様） */}
        <div className="flex justify-end">
          <SpeakerButton
            text={
              showOsaka ? (commentaryOsaka || commentary).join('\n\n') : commentary.join('\n\n')
            }
            voice={showOsaka ? 'female' : 'male'}
            className="-mr-4 -mb-4"
          />
        </div>
      </div>

      {/* ボタンエリア: 閲覧数+ええやん+広めたるセンタリング */}
      <div className="flex justify-center items-center mt-2 pt-6 border-t border-gray-200">
        <div className="flex items-center gap-3">
          <ArticleViewCounter articleId={articleId} lawCategory={lawCategory} law={law} />
          <LikeButton articleId={articleId} lawCategory={lawCategory} law={law} />
          <ShareButton
            popupDirection="up"
            articleParams={{ category: lawCategory, law, article: articleId }}
          />
        </div>
      </div>
    </div>
  );
}
