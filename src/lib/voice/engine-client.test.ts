import { describe, expect, it, vi } from 'vitest';
import { createEngine } from './engine-client';
import type { FromWorker, ToWorker } from './engine-protocol';

function fakeWorker() {
  const sent: ToWorker[] = [];
  const worker = {
    onmessage: null as null | ((e: { data: FromWorker }) => void),
    onerror: null as null | ((e: { message: string }) => void),
    onmessageerror: null,
    postMessage: (message: ToWorker) => void sent.push(message),
    terminate: vi.fn(),
  };
  const reply = (data: FromWorker) => worker.onmessage?.({ data });
  return { worker, sent, reply, make: () => worker as unknown as Worker };
}

async function ready() {
  const fake = fakeWorker();
  const onDeath = vi.fn();
  const creating = createEngine('female', {}, onDeath, fake.make);
  fake.reply({ type: 'ready' });
  return { ...fake, onDeath, engine: await creating };
}

const result = (id: number): FromWorker => ({
  type: 'result',
  id,
  samples: new Float32Array(1),
  sampleRate: 1,
});

describe('createEngine', () => {
  it('結果は id で対応づける(順番が入れ替わっても)', async () => {
    const { engine, reply } = await ready();
    const a = engine.synthesize('a');
    const b = engine.synthesize('b');
    reply({ type: 'synthError', id: 2, message: 'ng' });
    reply(result(1));
    await expect(a).resolves.toMatchObject({ sampleRate: 1 });
    await expect(b).rejects.toThrow('ng');
  });

  it('待っている要求が無いときに落ちても知らせ、以後は失敗する', async () => {
    const { engine, worker, onDeath } = await ready();
    worker.onerror?.({ message: 'crash' });
    expect(onDeath).toHaveBeenCalledTimes(1);
    await expect(engine.synthesize('a')).rejects.toThrow('crash');
    engine.dispose();
    expect(onDeath).toHaveBeenCalledTimes(1);
  });

  it('準備の失敗は reject する', async () => {
    const fake = fakeWorker();
    const creating = createEngine('male', {}, undefined, fake.make);
    fake.reply({ type: 'initError', message: 'bad' });
    await expect(creating).rejects.toThrow('bad');
    expect(fake.worker.terminate).toHaveBeenCalled();
  });

  it('応答が無ければ止める', async () => {
    const { engine, onDeath } = await ready();
    vi.useFakeTimers();
    const pending = engine.synthesize('a');
    const failed = expect(pending).rejects.toThrow('応答しません');
    await vi.advanceTimersByTimeAsync(60000);
    await failed;
    expect(onDeath).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
