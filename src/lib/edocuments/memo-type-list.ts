type MemoTypeRecord = {
  name: string; code: string; description: string | null; isActive: boolean;
  branchId: string | null; departmentId: string | null;
  branch: { name: string; code: string } | null;
  department: { name: string; code: string } | null;
};

export const defaultTypeFilters = { query: '', branch: '', department: '', status: '', order: 'newest' };

// The server orders by creation time, with the ID breaking ties.
export function filterMemoTypes<T extends MemoTypeRecord>(items: T[], filters: typeof defaultTypeFilters) {
  const words = filters.query.trim().toLowerCase().split(/\s+/);
  const inScope = (scope: string | null, value: string) =>
    !value || (value === '*' ? scope === null : scope === value);
  const matches = items.filter(item => {
    if (filters.status && item.isActive !== (filters.status === 'active')) return false;
    if (!inScope(item.branchId, filters.branch) || !inScope(item.departmentId, filters.department)) return false;
    const text = [item.code, item.name, item.description, item.branch?.name, item.branch?.code,
      item.department?.name, item.department?.code].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
  return filters.order === 'oldest' ? matches.reverse() : matches;
}
