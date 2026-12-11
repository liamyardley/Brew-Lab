import type { CSSProperties } from 'react';

/** The BrewTheory wordmark, with light lettering in dark mode. */
export const Logo = ({ style }: { style?: CSSProperties }) => (
  <picture>
    <source srcSet={`${import.meta.env.BASE_URL}logo-dark.png`} media="(prefers-color-scheme: dark)" />
    <img src={`${import.meta.env.BASE_URL}logo.png`} alt="BrewTheory: coffee dial-in and journal" style={{ height: 'auto', maxWidth: '100%', ...style }} />
  </picture>
);
