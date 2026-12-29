import React from 'react';

interface GlassProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'aside' | 'nav' | 'section';
  ref?: React.Ref<HTMLElement>;
}

/**
 * The only glass of the app: the top, the bottom bar, the menu of a topic, panels, windows and
 * notices. Never put one inside another, nor a topic in it: see `.glass` in index.css.
 */
export default function Glass({ as: Tag = 'div', className = '', ref, ...props }: GlassProps) {
  return <Tag ref={ref as React.Ref<any>} className={`glass text-ink ${className}`} {...props} />;
}
