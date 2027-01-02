import { readFileSync } from 'node:fs';
import { extra } from './modules.mjs';
const constructors = new Set([...extra, 'wallet', 'vault', 'poll', 'passes', 'workflow']);

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
const catalog = freeze(JSON.parse(readFileSync(new URL('./sectors/catalog.json', import.meta.url), 'utf8')));
const byId = new Map(catalog.sectors.map(s => [s.id, s]));
const cases = catalog.sectors.flatMap(s => s.subsectors.flatMap(t => t.usecases.map(u => freeze({sector: s.id, subsector: t.id, ...u}))));
export function createSectorCatalog(api) {
  function get(id) {
    if (!byId.has(id)) throw Error('Unknown CDC sector: ' + id);
    return byId.get(id);
  }
  return Object.freeze({
    list: () => catalog.sectors,
    get,
    find(filters = {}) {
      if (!filters || typeof filters !== 'object' || Array.isArray(filters) ||
          Object.keys(filters).some(k => !['sector', 'coverage', 'priority'].includes(k)))
        throw Error('Filter sectors by sector, coverage or priority.');
      if (filters.sector !== undefined) get(filters.sector);
      for (const [key, allowed] of [['coverage', catalog.status_definitions], ['priority', catalog.priority_definitions]])
        if (filters[key] !== undefined && !Object.hasOwn(allowed, filters[key])) throw Error('Unknown ' + key + '.');
      return Object.freeze(cases.filter(u => Object.entries(filters).every(([k,v]) => u[k] === v)));
    },
    contracts(id) {
      const names = new Set(get(id).subsectors.flatMap(t => t.usecases.flatMap(u => u.implementations)));
      // Native operations remain available in their existing named groups.
      return Object.freeze(Object.fromEntries([...names].filter(n => constructors.has(n) && typeof api[n] === 'function').map(n => [n, api[n]])));
    },
  });
}
