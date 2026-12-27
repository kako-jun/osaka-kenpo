'use client';
import { useEffect, useRef, useState } from 'react';
import { download, removeVoice, select, type VoiceState } from '@/lib/voice/controller';
import { sizeLabel, type BuiltinVoiceId } from '@/lib/voice/manifest';
import type { VoiceChoice } from '@/lib/voice/selection';

const NAMES: Record<VoiceChoice, string> = { browser: 'ブラウザ', female: '女声', male: '男声' };
const CHOICES: VoiceChoice[] = ['browser', 'female', 'male'];

const linkClass = 'shrink-0 rounded px-2 py-1 text-xs underline text-gray-600 hover:bg-gray-100';

function VoiceDetail({ id, state }: { id: BuiltinVoiceId; state: VoiceState }) {
  const status = state.voices[id];
  if (status.kind === 'downloading') {
    const percent = Math.floor((status.doneBytes / status.totalBytes) * 100);
    return (
      <div className="flex items-center gap-2 pl-6 text-xs text-gray-500">
        <progress className="h-2 min-w-0 flex-1" max={100} value={percent} />
        <span>取得中 {percent}%</span>
        <button type="button" className={linkClass} onClick={() => void removeVoice(id)}>
          中止
        </button>
      </div>
    );
  }
  if (status.kind === 'installed' || status.kind === 'error') {
    const failed = status.kind === 'error';
    return (
      <div className="flex flex-wrap items-center justify-between pl-6 text-xs text-gray-500">
        <span className={failed ? 'text-red-600' : ''}>{failed ? status.message : '取得済み'}</span>
        <span className="flex">
          {failed && (
            <button type="button" className={linkClass} onClick={() => void download(id)}>
              再試行
            </button>
          )}
          <button type="button" className={linkClass} onClick={() => void removeVoice(id)}>
            削除
          </button>
        </span>
      </div>
    );
  }
  if (status.kind === 'none' && (status.stored || state.choice === id)) {
    return (
      <div className="flex flex-wrap items-center justify-between pl-6 text-xs text-gray-500">
        <span>{status.stored ? '一部だけ端末にあるで' : ''}</span>
        <span className="flex">
          <button type="button" className={linkClass} onClick={() => void download(id)}>
            取得するで
          </button>
          {status.stored && (
            <button type="button" className={linkClass} onClick={() => void removeVoice(id)}>
              削除
            </button>
          )}
        </span>
      </div>
    );
  }
  return null;
}

export function VoiceMenu({ state }: { state: VoiceState }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const current = state.choice === 'browser' ? null : state.voices[state.choice];
  const note =
    current?.kind === 'downloading'
      ? ` ${Math.floor((current.doneBytes / current.totalBytes) * 100)}%`
      : current?.kind === 'error'
        ? ' !'
        : '';

  return (
    <div
      ref={ref}
      data-voice-menu
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`読み上げの声: ${NAMES[state.choice]}`}
        className="inline-flex h-9 items-center gap-1 rounded-lg bg-gray-100 px-3 text-sm text-gray-700 hover:bg-gray-200 touch-manipulation"
      >
        {NAMES[state.choice]}
        {note}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="absolute bottom-full right-0 z-10 mb-2 w-64 max-w-[calc(100vw-4rem)] cursor-default rounded-lg border border-gray-200 bg-white p-2 text-left shadow-xl">
          <fieldset>
            <legend className="sr-only">読み上げの声</legend>
            {CHOICES.map((choice) => (
              <div key={choice} className="py-1">
                <label className="flex cursor-pointer items-center gap-2 px-1 py-1 text-sm text-gray-800">
                  <input
                    type="radio"
                    className="accent-[#E94E77]"
                    checked={state.choice === choice}
                    disabled={
                      choice === 'browser' ? !state.browserSupported : !state.builtinSupported
                    }
                    onChange={() => select(choice)}
                  />
                  <span>{NAMES[choice]}</span>
                  {choice !== 'browser' && (
                    <span className="text-xs text-gray-500">（{sizeLabel(choice)}）</span>
                  )}
                </label>
                {choice !== 'browser' && <VoiceDetail id={choice} state={state} />}
              </div>
            ))}
          </fieldset>
          {!state.builtinSupported && (
            <p className="px-1 text-xs text-gray-500">このブラウザやと女声・男声は使えへんのや</p>
          )}
        </div>
      )}
    </div>
  );
}
