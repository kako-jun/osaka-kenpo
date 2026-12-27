import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const { TARGETS, transformPiperPlus } = createRequire(import.meta.url)(
  './slim-piper-plus-loader.cjs'
);

describe('slim-piper-plus-loader', () => {
  it('インストール済みの piper-plus の全対象を置換できる', () => {
    for (const [suffix] of TARGETS) {
      const file = path.join(process.cwd(), 'node_modules', suffix);
      const code = fs.readFileSync(file, 'utf8');
      expect(transformPiperPlus(code, file)).not.toBe(code);
    }
  });

  it('置換の対象が消えていたら失敗する', () => {
    expect(() => transformPiperPlus('x', `/a${TARGETS[0][0]}`)).toThrow();
  });
});
