// Scroll reveal with anime.js: children marked [data-reveal] rise in with a stagger, once.
import { useEffect, useRef, type ReactNode } from 'react';
import { animate, stagger } from 'animejs';

export default function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>('[data-reveal]');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    items.forEach((i) => { i.style.opacity = '0'; });
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      animate(items, { opacity: [0, 1], translateY: [24, 0], filter: ['blur(6px)', 'blur(0px)'], duration: 700, delay: stagger(90), ease: 'outCubic' });
      io.disconnect();
    }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}
