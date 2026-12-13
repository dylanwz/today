import { CARD_THEMES } from '../lib/cardThemes';
import type { Property } from '../lib/types';

interface Props {
  dateLabel: string;
  propertySums: Record<string, number>;
  propertyMap: Map<string, Property>;
}

export function StatsView({ dateLabel, propertySums, propertyMap }: Props) {
  const entries = Object.entries(propertySums);

  return (
    <section className="space-y-3.5">
      <div>
        <h3 className="text-[22px] font-extrabold tracking-tight text-pearl-aqua-900">
          Daily rollups
        </h3>
        <p className="text-xs font-medium text-pearl-aqua-700/80">
          Summed numeric properties for {dateLabel}
        </p>
      </div>

      {entries.length > 0 ? (
        <div className="grid grid-cols-2 gap-3">
          {entries.map(([propId, sum], idx) => {
            const prop = propertyMap.get(propId);
            const theme = CARD_THEMES[idx % CARD_THEMES.length];
            return (
              <div key={propId} className={`rounded-[24px] p-4 ${theme.bg}`}>
                <p className="text-xs font-bold uppercase tracking-wider text-pearl-aqua-800/75">
                  {prop?.label ?? 'Total'}
                </p>
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-pearl-aqua-900">
                  {Number(sum.toFixed(2))}
                  {prop?.unit ? (
                    <span className="ml-1 text-sm font-bold text-pearl-aqua-700">{prop.unit}</span>
                  ) : null}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[24px] bg-white p-6 text-center text-sm font-medium text-pearl-aqua-700">
          Log numeric properties today to see live rollups here.
        </div>
      )}
    </section>
  );
}
