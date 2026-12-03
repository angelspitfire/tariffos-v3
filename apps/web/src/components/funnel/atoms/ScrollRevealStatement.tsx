'use client';

import { useRef } from 'react';
import { m, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { tokenizeScrollWords } from '@/lib/funnel/scroll-reveal-words';

function ScrollWord({
  word,
  range,
  progress,
  hasTrailingSpace,
}: {
  word: string;
  range: [number, number];
  progress: MotionValue<number>;
  hasTrailingSpace: boolean;
}) {
  const opacity = useTransform(progress, range, [0.22, 1]);
  return (
    <>
      <m.span style={{ opacity }} className="inline-block">
        {word}
      </m.span>
      {hasTrailingSpace ? ' ' : null}
    </>
  );
}

export interface ScrollRevealStatementProps {
  text: string;
  className?: string;
}

export function ScrollRevealStatement({ text, className }: ScrollRevealStatementProps) {
  const containerRef = useRef<HTMLParagraphElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.88', 'end 0.52'],
  });

  if (prefersReducedMotion) {
    return <p className={className}>{text}</p>;
  }

  const tokens = tokenizeScrollWords(text);
  return (
    <p ref={containerRef} className={className}>
      {tokens.map((token) => (
        <ScrollWord
          key={token.id}
          word={token.word}
          range={token.range}
          progress={scrollYProgress}
          hasTrailingSpace={token.hasTrailingSpace}
        />
      ))}
    </p>
  );
}
