import Image from 'next/image';
import { Quote } from 'lucide-react';
import { siteConfig, type TestimoniItem } from '@/config/site';

interface TestimoniProps {
  items?: TestimoniItem[];
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function Testimoni({ items = siteConfig.testimoni.items }: TestimoniProps) {
  if (items.length === 0) {
    return null;
  }

  const { testimoni } = siteConfig;
  const isSingle = items.length === 1;
  const gridClass =
    items.length === 2
      ? 'grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-5xl mx-auto'
      : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8';

  return (
    <section
      id="testimoni"
      aria-labelledby="testimoni-heading"
      className="py-16 md:py-24 bg-background border-b border-border scroll-mt-16 md:scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-10 md:mb-12">
          <span className="inline-block text-xs md:text-sm font-semibold tracking-wider uppercase text-brand-accent-strong bg-accent-surface px-3 py-1.5 rounded-full border border-brand-accent/20 mb-3">
            {testimoni.badge}
          </span>
          <h2
            id="testimoni-heading"
            className="text-2xl sm:text-3xl md:text-4xl font-bold text-brand-primary tracking-tight mb-4"
          >
            {testimoni.title}
          </h2>
          <p className="text-base sm:text-lg text-text-secondary leading-relaxed">
            {testimoni.description}
          </p>
        </div>

        {isSingle ? (
          <div data-layout="spotlight" className="max-w-4xl mx-auto">
            {items.map((item) => (
              <figure
                key={item.id}
                className="bg-surface rounded-2xl border border-border border-l-4 border-l-brand-accent p-6 sm:p-10 md:p-12 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-accent-surface text-brand-accent-strong border border-brand-accent/20 flex items-center justify-center shrink-0">
                    <Quote className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center text-xs font-semibold text-brand-accent-strong bg-accent-surface px-3 py-1.5 rounded-full border border-brand-accent/20">
                    Layanan: {item.service}
                  </span>
                </div>

                <blockquote className="text-lg sm:text-xl md:text-2xl font-medium text-brand-primary leading-relaxed tracking-tight">
                  <p>&ldquo;{item.quote}&rdquo;</p>
                </blockquote>

                <figcaption className="mt-8 pt-6 border-t border-border flex items-center gap-3.5 sm:gap-4">
                  {item.logo ? (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-border p-1.5 shadow-xs flex items-center justify-center shrink-0">
                      <Image
                        src={item.logo.src}
                        alt={item.logo.alt}
                        width={item.logo.width}
                        height={item.logo.height}
                        sizes="(min-width: 640px) 80px, 64px"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div
                      className="w-11 h-11 rounded-full bg-brand-primary text-white font-semibold text-sm flex items-center justify-center shrink-0 select-none"
                      aria-hidden="true"
                    >
                      {getInitials(item.author)}
                    </div>
                  )}
                  <div>
                    <cite className="not-italic block text-base sm:text-lg font-bold text-brand-primary">
                      {item.author}
                    </cite>
                    <p className="text-sm text-text-secondary">
                      {item.role}, {item.company}
                    </p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div data-layout="grid" className={gridClass}>
            {items.map((item) => (
              <figure
                key={item.id}
                className="bg-surface rounded-xl border border-border p-6 sm:p-8 flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div className="w-10 h-10 rounded-lg bg-accent-surface text-brand-accent-strong border border-brand-accent/20 flex items-center justify-center shrink-0">
                      <Quote className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="inline-flex items-center text-xs font-semibold text-brand-accent-strong bg-accent-surface px-3 py-1.5 rounded-full border border-brand-accent/20">
                      Layanan: {item.service}
                    </span>
                  </div>

                  <blockquote className="text-base sm:text-lg font-medium text-brand-primary leading-relaxed">
                    <p>&ldquo;{item.quote}&rdquo;</p>
                  </blockquote>
                </div>

                <figcaption className="mt-6 pt-5 border-t border-border flex items-center gap-3">
                  {item.logo ? (
                    <div className="w-14 h-14 rounded-lg bg-white border border-border p-1.5 shadow-xs flex items-center justify-center shrink-0">
                      <Image
                        src={item.logo.src}
                        alt={item.logo.alt}
                        width={item.logo.width}
                        height={item.logo.height}
                        sizes="56px"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full bg-brand-primary text-white font-semibold text-sm flex items-center justify-center shrink-0 select-none"
                      aria-hidden="true"
                    >
                      {getInitials(item.author)}
                    </div>
                  )}
                  <div>
                    <cite className="not-italic block text-sm sm:text-base font-bold text-brand-primary">
                      {item.author}
                    </cite>
                    <p className="text-xs sm:text-sm text-text-secondary">
                      {item.role}, {item.company}
                    </p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
