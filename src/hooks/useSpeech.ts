'use client';
import { useEffect, useId, useSyncExternalStore } from 'react';
import { browserVoiceSupported } from '@/lib/voice/browser-voice';
import { getState, SERVER_STATE, speak, stop, subscribe } from '@/lib/voice/controller';

export const useSpeech = () => {
  const id = useId();
  const state = useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
  const isSpeaking = state.speaker === id;

  // 読み上げ中にこのボタンが消えたら(別の条文へ移ったら)止める
  useEffect(
    () => () => {
      if (getState().speaker === id) stop();
    },
    [id]
  );

  return {
    state,
    speak: (paragraphs: string[]) => speak(id, paragraphs),
    stop,
    isSpeaking,
    // サーバーでは表示しておき、クライアントでどちらも使えないときだけ隠す
    isSupported: typeof window === 'undefined' || browserVoiceSupported() || state.builtinSupported,
  };
};
