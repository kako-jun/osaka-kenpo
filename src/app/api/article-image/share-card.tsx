import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type ShareCardText } from '@/lib/share_card';

function Lines({ lines, height }: { lines: string[]; height: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {lines.map((line, index) => (
        <div key={index} style={{ display: 'flex', height, whiteSpace: 'pre' }}>
          {line}
        </div>
      ))}
    </div>
  );
}

export function ShareCard({ lawName, headingLines, bodyLines, isOriginal }: ShareCardText) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        backgroundColor: '#FFF8DC',
        padding: '40px 56px',
        fontFamily: '"Klee One"',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'center', color: '#8B4513', fontSize: 32 }}>
        <Lines lines={[lawName]} height={48} />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          color: '#E94E77',
          fontSize: 50,
          marginBottom: 20,
        }}
      >
        <Lines lines={headingLines} height={66} />
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          justifyContent: 'center',
          backgroundColor: 'white',
          border: '3px solid #E94E77',
          borderRadius: 16,
          padding: '0 32px',
          color: '#333',
          fontSize: 36,
          overflow: 'hidden',
        }}
      >
        {isOriginal && (
          <div style={{ display: 'flex', height: 32, color: '#8B4513', fontSize: 24 }}>原文</div>
        )}
        <Lines lines={bodyLines} height={56} />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          color: '#8B4513',
          fontSize: 26,
          marginTop: 16,
          height: 38,
        }}
      >
        おおさかけんぽう - osaka-kenpo.llll-ll.com
      </div>
    </div>
  );
}
