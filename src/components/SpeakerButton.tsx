import { useSpeech } from '@/hooks/useSpeech';
import { VoiceMenu } from './VoiceMenu';

interface SpeakerButtonProps {
  /** 読み上げる段落 */
  paragraphs: string[];
  className?: string;
}

export const SpeakerButton = ({ paragraphs, className = '' }: SpeakerButtonProps) => {
  const { state, speak, stop, isSpeaking, isPreparing, isSupported } = useSpeech();

  // ブラウザの声が無い端末で、内蔵の声も選んでいない(読めるものが無い)
  const unavailable =
    !state.browserSupported &&
    (state.choice === 'browser' || state.voices[state.choice].kind !== 'installed');

  if (!isSupported) {
    return null; // ブラウザが対応していない場合は表示しない
  }

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isSpeaking) {
      stop();
    } else {
      speak(paragraphs);
    }
  };

  return (
    // ドロップダウンの中の操作は、カードの表示切り替えに伝えない
    <div
      className={`relative flex items-center gap-2 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {isPreparing && (
        <span role="status" className="text-xs text-gray-500">
          準備中…
        </span>
      )}
      <VoiceMenu state={state} />
      <button
        onClick={handleClick}
        className={`
        inline-flex items-center justify-center
        w-12 h-12 rounded-full
        bg-gray-100 hover:bg-gray-200 active:bg-gray-300
        text-gray-600 hover:text-gray-800
        transition-all duration-200
        shadow-sm hover:shadow-md
        touch-manipulation disabled:opacity-40
        ${isSpeaking ? 'animate-pulse bg-blue-100 text-blue-600' : ''}
      `}
        title={
          unavailable
            ? 'この端末はブラウザの声を使えません。左のメニューで声を選んでください'
            : isSpeaking
              ? '停止'
              : '音声で読み上げ'
        }
        disabled={unavailable}
        type="button"
      >
        {isSpeaking ? (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
          </svg>
        )}
      </button>
    </div>
  );
};
