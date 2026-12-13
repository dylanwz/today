interface Props {
  weekday: string;
  dateLabel: string;
}

export function DateHero({ weekday, dateLabel }: Props) {
  return (
    <section className="pt-1">
      <p className="text-xs font-bold uppercase tracking-[0.09em] text-royal-gold-600">
        {weekday || 'TODAY'}
      </p>
      <h2 className="mt-0.5 text-[34px] font-extrabold leading-[1.1] tracking-[-0.03em] text-pearl-aqua-900">
        {dateLabel}
      </h2>
    </section>
  );
}
