import { describe, expect, it } from 'vitest';
import { platforms } from '@/app/components/share/sharePlatforms';
import { lawsMetadata } from '@/data/lawsMetadata';
import { getXHashtags, LAW_COUNTRY_TAGS } from './x_hashtags';

const tags = (path: string) => getXHashtags(`https://osaka-kenpo.llll-ll.com${path}`).join(',');

describe('getXHashtags', () => {
  it.each([
    ['', 'おおさかけんぽう,法律,憲法'],
    ['/', 'おおさかけんぽう,法律,憲法'],
    ['/about', 'おおさかけんぽう,法律'],
    ['/law/jp', 'おおさかけんぽう,法律'],
    ['/law/jp/minpou/1', 'おおさかけんぽう,法律'],
    ['/law/jp/constitution', 'おおさかけんぽう,法律,憲法'],
    ['/law/jp/constitution/9?x=1', 'おおさかけんぽう,法律,憲法'],
    ['/law/jp_hist/jushichijo_kenpo/1', 'おおさかけんぽう,法律,憲法,日本史'],
    ['/law/jp_hist/goseibai_shikimoku', 'おおさかけんぽう,法律,日本史'],
    ['/law/world/german_basic_law/1', 'おおさかけんぽう,法律,憲法,ドイツ'],
    ['/law/world_hist/weimarer_verfassung', 'おおさかけんぽう,法律,憲法,ドイツ,世界史'],
    ['/law/world/us_constitution/1', 'おおさかけんぽう,法律,憲法,アメリカ'],
    ['/law/world/prc_constitution/1', 'おおさかけんぽう,法律,憲法,中国'],
    ['/law/world_hist/magna_carta/1', 'おおさかけんぽう,法律,イギリス,世界史'],
    ['/law/world_hist/hammurabi_code/1', 'おおさかけんぽう,法律,世界史'],
    ['/law/treaty/un_charter/1', 'おおさかけんぽう,法律,条約'],
  ])('%s', (path, expected) => {
    expect(path ? tags(path) : getXHashtags('https://osaka-kenpo.llll-ll.com').join(',')).toBe(
      expected
    );
  });

  it('公開済みの海外の法令はすべて国のタグの判断がある', () => {
    const undecided = lawsMetadata.categories
      .flatMap((c) => c.laws)
      .filter((l) => l.status === 'available' && /^\/law\/world(_hist)?\//.test(l.path))
      .filter((l) => !(l.id in LAW_COUNTRY_TAGS))
      .map((l) => l.id);
    expect(undecided).toEqual([]);
  });
});

describe('共有先への反映', () => {
  it('X にだけハッシュタグを付ける', () => {
    for (const platform of platforms) {
      const url = new URL(platform.getUrl('題', 'https://example.com/a', ['法律', '憲法']));
      expect(url.searchParams.get('hashtags')).toBe(platform.id === 'x' ? '法律,憲法' : null);
    }
  });
});
