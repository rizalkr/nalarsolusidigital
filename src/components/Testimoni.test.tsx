import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Testimoni } from './Testimoni';
import { siteConfig, type TestimoniItem } from '@/config/site';

const sampleTestimonials: TestimoniItem[] = [
  {
    id: 'client-1',
    quote: 'Komunikasi jelas dan hasil sesuai kesepakatan awal.',
    author: 'Budi Santoso',
    role: 'Pemilik',
    company: 'CV Maju Jaya',
    service: 'Website Company Profile',
  },
  {
    id: 'client-2',
    quote: 'Alur pengerjaan rapi dan tepat waktu.',
    author: 'Siti Aminah',
    role: 'Manajer',
    company: 'PT Berkah Bersama',
    service: 'Katalog Digital',
  },
  {
    id: 'client-3',
    quote: 'Sangat membantu merapikan pencatatan operasional usaha.',
    author: 'Andi Wijaya',
    role: 'Direktur',
    company: 'UD Karya Mandiri',
    service: 'Sistem Administrasi Digital',
  },
];

describe('Testimoni Component', () => {
  it('renders section landmark with proper id, spacing, background, and container constraints', () => {
    const { container } = render(<Testimoni />);
    const section = container.querySelector('section#testimoni');
    expect(section).toBeInTheDocument();
    expect(section).toHaveAttribute('aria-labelledby', 'testimoni-heading');
    expect(section).toHaveClass('bg-background', 'border-b', 'scroll-mt-16', 'md:scroll-mt-20');

    const directDivs = container.querySelectorAll('section#testimoni > div');
    expect(directDivs).toHaveLength(1);
    expect(directDivs[0].className).toMatch(/px-4/);
    expect(directDivs[0].className).toMatch(/mx-auto/);
  });

  it('renders section badge, h2 heading, and description from config', () => {
    render(<Testimoni />);
    expect(screen.getByText(siteConfig.testimoni.badge)).toBeInTheDocument();

    const heading = screen.getByRole('heading', { level: 2, name: siteConfig.testimoni.title });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveAttribute('id', 'testimoni-heading');

    expect(screen.getByText(siteConfig.testimoni.description)).toBeInTheDocument();
  });

  it('renders single spotlight layout for default single testimonial', () => {
    const { container } = render(<Testimoni />);
    const first = siteConfig.testimoni.items[0];

    expect(container.querySelector('[data-layout="spotlight"]')).toBeInTheDocument();
    expect(container.querySelector('[data-layout="grid"]')).not.toBeInTheDocument();

    const blockquote = container.querySelector('blockquote');
    expect(blockquote).toBeInTheDocument();
    expect(blockquote).toHaveTextContent(first.quote);

    const figcaption = container.querySelector('figcaption');
    expect(figcaption).toBeInTheDocument();
    expect(figcaption).toHaveTextContent(first.author);
    expect(figcaption).toHaveTextContent(`${first.role}, ${first.company}`);

    expect(screen.getByText(`Layanan: ${first.service}`)).toBeInTheDocument();
    expect(screen.getByAltText('Logo CV Laban Etan Borepile')).toBeInTheDocument();
    expect(screen.queryByText('UW')).not.toBeInTheDocument();
  });

  it('switches to a 2-column grid layout when 2 testimonials are provided', () => {
    const { container } = render(<Testimoni items={sampleTestimonials.slice(0, 2)} />);
    const grid = container.querySelector('[data-layout="grid"]');
    expect(grid).toBeInTheDocument();
    expect(grid).toHaveClass('md:grid-cols-2');
    expect(container.querySelectorAll('blockquote')).toHaveLength(2);
    expect(screen.getByText('BS')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('SA')).toHaveAttribute('aria-hidden', 'true');
  });

  it('switches to a 3-column grid layout when 3 testimonials are provided', () => {
    const { container } = render(<Testimoni items={sampleTestimonials} />);
    const grid = container.querySelector('[data-layout="grid"]');
    expect(grid).toBeInTheDocument();
    expect(grid).toHaveClass('lg:grid-cols-3');
    expect(container.querySelectorAll('blockquote')).toHaveLength(3);
    expect(screen.getByText('BS')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('SA')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('AW')).toHaveAttribute('aria-hidden', 'true');
  });

  it('returns null when items array is empty', () => {
    const { container } = render(<Testimoni items={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('enforces content guardrails: no emojis, star ratings, preview media, prices, tender/SBU claims, or Gmail', () => {
    const { container } = render(<Testimoni />);
    const text = container.textContent || '';

    const emojiRegex =
      /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E0}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;
    expect(emojiRegex.test(text)).toBe(false);
    expect(text).not.toMatch(/[★☆⭐]/);
    expect(text).not.toMatch(/\b(Rp|IDR)\b/i);
    expect(text).not.toMatch(/siap tender|\bSBU\b/i);
    expect(text).not.toMatch(/gmail/i);

    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('alt')).toMatch(/Logo CV Laban Etan Borepile/i);
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });
});
