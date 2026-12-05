'use client';

interface InlineScriptProps {
  html: string;
}

/**
 * Renders an inline script synchronously during SSR (`type="text/javascript"`)
 * while switching to `type="text/plain"` on client renders to avoid React 19's
 * client-side `<script>` warning.
 */
export function InlineScript({ html }: InlineScriptProps) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
