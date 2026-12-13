import { CARD_THEMES } from '../lib/cardThemes';
import { getGroupPath } from '../lib/groups';
import type { Flag, Group, Tag, Trackable } from '../lib/types';
import { TrackableModalTrigger } from './TrackableModalTrigger';

interface Props {
  date: string;
  groups: Group[];
  trackables: Trackable[];
  flags: Flag[];
  groupMap: Map<string, Group>;
  trackableTagsMap: Map<string, Tag[]>;
}

export function DirectoryView({
  date,
  groups,
  trackables,
  flags,
  groupMap,
  trackableTagsMap,
}: Props) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-[22px] font-extrabold tracking-tight text-pearl-aqua-900">Directory</h3>
        <p className="text-xs font-medium text-pearl-aqua-700/80">
          Groups, trackables, tags, and correlation flags
        </p>
      </div>

      <div className="space-y-2.5">
        {groups.map((group) => {
          const groupTrackables = trackables.filter((t) => t.group_id === group.group_id);
          if (groupTrackables.length === 0) return null;

          return (
            <div
              key={group.group_id}
              className="rounded-[24px] bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-powder-blue-600">
                {getGroupPath(group, groupMap)}
              </p>
              <div className="mt-2.5 space-y-2">
                {groupTrackables.map((t, i) => {
                  const tags = trackableTagsMap.get(t.trackable_id) ?? [];
                  const theme = CARD_THEMES[i % CARD_THEMES.length];
                  return (
                    <div
                      key={t.trackable_id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-pearl-aqua-50/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg leading-none" role="img" aria-hidden="true">
                          {t.emoji ?? theme.defaultEmoji}
                        </span>
                        <div>
                          <p className="text-sm font-extrabold text-pearl-aqua-900">{t.name}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            {t.pinned_meta && (
                              <span className="text-[11px] font-semibold text-pearl-aqua-700">
                                {t.pinned_meta}
                              </span>
                            )}
                            {tags.map((tag) => (
                              <span
                                key={tag.tag_id}
                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-powder-blue-700"
                              >
                                #{tag.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <TrackableModalTrigger
                        trackable={t}
                        date={date}
                        availableFlags={flags}
                        groupLabel={getGroupPath(group, groupMap)}
                        groupTrackables={groupTrackables}
                        accentBgClass={theme.bg}
                        fallbackEmoji={theme.defaultEmoji}
                        className="rounded-full bg-pearl-aqua-900 px-3 py-1 text-xs font-bold text-white transition hover:bg-pearl-aqua-800"
                      >
                        + Log
                      </TrackableModalTrigger>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {flags.length > 0 && (
        <div className="rounded-[24px] bg-white p-4 shadow-[0_4px_16px_rgba(16,35,35,0.04)]">
          <p className="text-xs font-bold uppercase tracking-wider text-royal-gold-700">
            Available Flags
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {flags.map((flag) => (
              <span
                key={flag.flag_id}
                className="rounded-full bg-jasmine-100 px-3 py-1 text-xs font-bold text-jasmine-900"
              >
                {flag.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
