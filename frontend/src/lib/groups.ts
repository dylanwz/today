import type { Group } from './types';

export function getGroupPath(
  group: Group,
  groupMap: Map<string, Group>,
  separator = ' · '
): string {
  const parts: string[] = [];
  let current: Group | undefined = group;
  const visited = new Set<string>();
  while (current && !visited.has(current.group_id)) {
    visited.add(current.group_id);
    parts.unshift(current.name);
    current = current.parent_id ? groupMap.get(current.parent_id) : undefined;
  }
  return parts.join(separator);
}
