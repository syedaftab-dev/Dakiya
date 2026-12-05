import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LandingPage } from '../src/pages/LandingPage';
import { PostmarkMark } from '../src/components/PostmarkMark';

describe('web UI components', () => {
  it('renders PostmarkMark SVG with rotated rank label', () => {
    const html = renderToStaticMarkup(<PostmarkMark label={1} tone="postmark" />);
    expect(html).toContain('aria-label="Rank 1"');
    expect(html).toContain('rotate(-6deg)');
  });

  it('renders LandingPage with tagline and grounded demo claims', () => {
    const qc = new QueryClient();
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(html).toContain('Write to founders like you actually read their work.');
    expect(html).toContain('Start with your CV');
    expect(html).toContain('Tessera-RAG');
  });
});
