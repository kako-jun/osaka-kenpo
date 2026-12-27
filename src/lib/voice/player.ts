// 内蔵の声の再生。文ごとに合成し、次の文は再生中に先読みする。
// stop() や次の play() で世代が進むと、古い世代の結果は鳴らさない。
// DOM・Worker には触れず、合成と音の出力は外から受け取る。
import type { SynthesizedAudio } from './engine-protocol';
import type { Segment } from './segments';

export interface AudioContextLike {
  readonly currentTime: number;
  readonly destination: AudioNode;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
}

export interface PlayRequest {
  segments: Segment[];
  playbackRate: number;
  context: AudioContextLike;
  synthesize: (text: string) => Promise<SynthesizedAudio>;
  /** 最初の音を予約したとき */
  onStart?: () => void;
}

/** 実際に予約した1片の記録(検証用) */
export interface PlayedPiece {
  text: string;
  startTime: number;
  duration: number;
  pauseMs: number;
  samples: number;
  sampleRate: number;
}

export type PlayResult =
  | { kind: 'done' }
  | { kind: 'stopped' }
  /** 失敗した片と、まだ読んでいない残り */
  | { kind: 'failed'; rest: Segment[]; error: unknown };

export class Player {
  private generation = 0;
  private source: AudioBufferSourceNode | null = null;
  private finish: (() => void) | null = null;
  history: PlayedPiece[] = [];

  stop(): void {
    this.generation++;
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    this.finish?.();
    this.finish = null;
  }

  async play(request: PlayRequest): Promise<PlayResult> {
    this.stop();
    const generation = this.generation;
    const { segments, playbackRate, context } = request;
    const audios: (Promise<SynthesizedAudio> | undefined)[] = [];
    const synth = (i: number) => {
      if (!audios[i]) {
        audios[i] = request.synthesize(segments[i].text);
        // 停止で捨てた要求の失敗を、未処理にしない
        audios[i]?.catch(() => {});
      }
      return audios[i] as Promise<SynthesizedAudio>;
    };
    let previousEnd = 0;
    this.history = [];

    for (let i = 0; i < segments.length; i++) {
      try {
        const audio = await synth(i);
        if (generation !== this.generation) return { kind: 'stopped' };
        if (audio.samples.length === 0) continue;
        const buffer = context.createBuffer(1, audio.samples.length, audio.sampleRate);
        buffer.getChannelData(0).set(audio.samples);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = playbackRate;
        source.connect(context.destination);
        const pauseMs = previousEnd ? segments[i].pauseMs : 0;
        const startTime = Math.max(context.currentTime, previousEnd + pauseMs / 1000);
        const duration = buffer.duration / playbackRate;
        previousEnd = startTime + duration;
        const ended = new Promise<void>((resolve) => {
          this.finish = resolve;
          source.onended = () => resolve();
        });
        this.source = source;
        source.start(startTime);
        if (!this.history.length) request.onStart?.();
        this.history.push({
          text: segments[i].text,
          startTime,
          duration,
          pauseMs,
          samples: audio.samples.length,
          sampleRate: audio.sampleRate,
        });
        if (i + 1 < segments.length) void synth(i + 1);
        await ended;
        if (generation !== this.generation) return { kind: 'stopped' };
        source.disconnect();
        this.source = null;
      } catch (error) {
        if (generation !== this.generation) return { kind: 'stopped' };
        return { kind: 'failed', rest: segments.slice(i), error };
      }
    }
    return { kind: 'done' };
  }
}
