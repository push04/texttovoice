const P: Record<string, string> = {
  logo: 'M4 9v6 M8 6v12 M12 3v18 M16 7v10 M20 10v4',
  create: 'M4 20h4L19 9l-4-4L4 16v4z M13.5 6.5l4 4',
  voices: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M6 11a6 6 0 0 0 12 0 M12 17v4 M9 21h6',
  library: 'M5 4h14v5H5z M5 11h14v5H5z M5 18h14',
  play: 'M8 5.5v13l11-6.5z', pause: 'M8 5v14 M16 5v14',
  down: 'M12 4v11 M7.5 11L12 15.5 16.5 11 M5 20h14', share: 'M12 15V4 M8 7.5L12 4l4 3.5 M6 11v8h12v-8',
  trash: 'M5 7h14 M10 7V4h4v3 M7 7l1 13h8l1-13', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z',
  check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12 M18 6L6 18', paste: 'M9 4h6v3H9z M7 5.5H5v15h14v-15h-2', back: 'M15 5l-7 7 7 7',
  chev: 'M9 6l6 6-6 6', speed: 'M4 17a8 8 0 1 1 16 0 M12 17l4-6', reuse: 'M4 12a8 8 0 0 1 14-5l2 2 M20 4v5h-5 M20 12a8 8 0 0 1-14 5l-2-2 M4 20v-5h5',
};
export default function Icon({ n, s = 22, fill = false }: { n: keyof typeof P | string; s?: number; fill?: boolean }) {
  const solid = n === 'play' || fill;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill={solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={n === 'play' ? 1.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={P[n]} />
    </svg>
  );
}
