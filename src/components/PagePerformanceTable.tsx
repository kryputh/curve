import { CommandSearch } from './BoardUIControls';
/* Adapted from uvain's Layro Data Table: https://21st.dev/@uvain/components/data-table-bulk-actions
 * MIT License. Copyright (c) Mohamed Uvaish.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
import { useMemo, useState, type CSSProperties } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel,
  getSortedRowModel, useReactTable, type ColumnDef, type SortingState, type VisibilityState,
} from '@tanstack/react-table';
import {
  ArrowDown, ArrowUp, BookOpen, ChartNoAxesCombined, Check, ChevronLeft, ChevronRight,
  ChevronsUpDown, CodeXml, Columns3, House, Inbox, Info, Mail, Newspaper, PlugZap,
  Search, SearchCode, Tags, X, type LucideIcon,
} from 'lucide-react';
import '../styles/page-performance-table.css';
import { AnalyticsInspector, type AnalyticsDetail } from './AnalyticsInspector';
import { useAnalyticsPreference } from './useAnalyticsPreference';

export interface PagePerformanceRow {
  path: string;
  title: string;
  views: number;
  visitors: number;
  seconds: number;
  bounce: number;
}
const pageIcons: Record<string, LucideIcon> = {
  '/': House, '/docs': BookOpen, '/tools/transaction-explorer': SearchCode,
  '/integrations': PlugZap, '/analytics': ChartNoAxesCombined, '/pricing': Tags,
  '/blog': Newspaper, '/about': Info, '/developers': CodeXml, '/contact': Mail,
};
const number = (value: number) => value.toLocaleString('en-US');
const columnLabels: Record<string, string> = {
  views: 'Views', visitors: 'Visitors', seconds: 'Avg. time', bounce: 'Bounce rate',
};

export function PagePerformanceTable({ data }: { data: PagePerformanceRow[] }) {
  const [sorting, setSorting] = useAnalyticsPreference<SortingState>('pages-sort', [{ id: 'views', desc: true }]);
  const [search, setSearch] = useAnalyticsPreference('pages-search', '');
  const [visibility, setVisibility] = useAnalyticsPreference<VisibilityState>('pages-columns', {});
  const [detail, setDetail] = useState<AnalyticsDetail | null>(null);
  const columns = useMemo<ColumnDef<PagePerformanceRow>[]>(() => {
    const maxViews = Math.max(1, ...data.map(row => row.views));
    return [
      { id: 'pageIcon', header: '', enableSorting: false, enableHiding: false, size: 44,
        cell: ({ row }) => {
          const Icon = pageIcons[row.original.path] ?? BookOpen;
          return <Icon size={17} strokeWidth={1.6} aria-hidden="true" />;
        },
      },
      { id: 'page', accessorKey: 'title', header: 'Page', enableHiding: false,
        cell: ({ row: { original: page } }) => <button type="button" className="page-table-name page-table-open" aria-label={`Inspect ${page.title} page`} onClick={() => setDetail({ title: page.title, context: 'Page performance', description: page.path,
          values: [{ label: 'Views', value: number(page.views) }, { label: 'Visitors', value: Number.isFinite(page.visitors)?number(page.visitors):"—" }, { label: 'Average time', value: Number.isFinite(page.seconds)?`${Math.floor(page.seconds / 60)}m ${page.seconds % 60}s`:"—" }, { label: 'Bounce rate', value: Number.isFinite(page.bounce)?`${page.bounce.toFixed(1)}%`:"—" }] })}>{page.title}</button>,
      },
      { accessorKey: 'views', header: 'Views', cell: ({ getValue }) => {
          const value = Number(getValue());
          return <div className="page-view-cell"><span>{number(value)}</span><span className="page-view-track" aria-hidden="true"><span style={{ '--view-share': `${value / maxViews * 100}%` } as CSSProperties} /></span></div>;
        },
      },
      { accessorKey: 'visitors', header: 'Visitors', cell: ({ getValue }) => Number.isFinite(getValue())?number(Number(getValue())):"—" },
      { accessorKey: 'seconds', header: 'Avg. time', cell: ({ getValue }) => {
          const seconds = Number(getValue()); if(!Number.isFinite(seconds))return "—";
          return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
        },
      },
      { accessorKey: 'bounce', header: 'Bounce rate', cell: ({ getValue }) => Number.isFinite(getValue())?Number(getValue()).toFixed(1)+"%":"—" },
    ];
  }, [data]);
  const table = useReactTable({
    data, columns,
    state: { sorting, globalFilter: search, columnVisibility: visibility },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    onColumnVisibilityChange: setVisibility,
    getRowId: row => row.path,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: (row, _column, value) => `${row.original.title} ${row.original.path}`.toLowerCase().includes(String(value).toLowerCase()),
    initialState: { pagination: { pageSize: 7 } },
  });
  const count = table.getFilteredRowModel().rows.length;
  const page = table.getState().pagination.pageIndex;
  const clearSearch = () => { setSearch(''); table.setPageIndex(0); };

  return <div className="page-data-table">
    <AnalyticsInspector detail={detail} onClose={() => setDetail(null)} />
    <div className="page-table-toolbar">
      <CommandSearch>
        <Search size={14} aria-hidden="true" />
        <input type="search" aria-label="Search pages" placeholder="Search pages…" value={search}
          onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }}
          onKeyDown={event => { if (event.key === 'Escape') clearSearch(); }} />
        {search && <button type="button" aria-label="Clear search" onClick={clearSearch}><X size={13} /></button>}
      </CommandSearch>
      <Menu.Root>
        <Menu.Trigger asChild><button type="button" className="page-columns-trigger"><Columns3 size={14} aria-hidden="true" />Columns</button></Menu.Trigger>
        <Menu.Portal><Menu.Content className="page-column-menu curve-select-menu" align="end" sideOffset={6} collisionPadding={12}>
          <Menu.Label className="page-column-menu-label">Show columns</Menu.Label>
          {table.getAllLeafColumns().filter(column => column.getCanHide()).map(column => (
            <Menu.CheckboxItem key={column.id} className="page-column-menu-item curve-select-option" checked={column.getIsVisible()}
              onCheckedChange={value => column.toggleVisibility(value === true)} onSelect={event => event.preventDefault()}>
              <span className="page-column-menu-check"><Menu.ItemIndicator><Check size={13} /></Menu.ItemIndicator></span>
              {columnLabels[column.id]}
            </Menu.CheckboxItem>
          ))}
        </Menu.Content></Menu.Portal>
      </Menu.Root>
    </div>
    <div className="page-table-viewport" tabIndex={0} aria-label="Page performance table scroll area">
      <table aria-label="Page performance" className="page-performance-table">
        <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => {
          const sorted = header.column.getIsSorted();
          const isNumeric = header.column.id !== 'page' && header.column.id !== 'pageIcon';
          return <th key={header.id} scope="col" data-numeric={isNumeric || undefined} data-column={header.column.id}
            aria-label={header.column.id === 'pageIcon' ? 'Page icon' : undefined}
            aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : header.column.getCanSort() ? 'none' : undefined}>
            {header.column.getCanSort() ? <button type="button" onClick={header.column.getToggleSortingHandler()}>
              {flexRender(header.column.columnDef.header, header.getContext())}
              {sorted === 'asc' ? <ArrowUp size={12} /> : sorted === 'desc' ? <ArrowDown size={12} /> : <ChevronsUpDown size={12} />}
            </button> : flexRender(header.column.columnDef.header, header.getContext())}
          </th>;
        })}</tr>)}</thead>
        <tbody>{table.getRowModel().rows.length === 0 ? <tr><td colSpan={table.getVisibleLeafColumns().length} className="page-table-empty">
          <Inbox size={24} strokeWidth={1.5} /><strong>{data.length === 0 ? 'No pages recorded yet' : 'No matching pages'}</strong><span>{data.length === 0 ? 'Page views, unique visitors, and bounce rates will populate here once web tracking collects visits.' : 'Try a different page name.'}</span>{search && <button type="button" onClick={clearSearch}>Clear search</button>}
        </td></tr> : table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}
          data-column={cell.column.id} data-numeric={cell.column.id !== 'page' && cell.column.id !== 'pageIcon' || undefined}>
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>)}</tr>)}</tbody>
      </table>
    </div>
    <footer className="page-table-footer">
      <span aria-live="polite">{count === 0 ? '0 pages' : `${page * 7 + 1}–${Math.min(count, (page + 1) * 7)} of ${count} pages`}</span>
      {table.getPageCount() > 1 && <nav aria-label="Page table pagination">
        <button type="button" className="page-table-step" aria-label="Previous pages" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft size={14} />Previous</button>
        {Array.from({ length: table.getPageCount() }, (_, index) => <button key={index} type="button" aria-label={`Page ${index + 1}`} aria-current={page === index ? 'page' : undefined} onClick={() => table.setPageIndex(index)}>{index + 1}</button>)}
        <button type="button" className="page-table-step" aria-label="Next pages" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next<ChevronRight size={14} /></button>
      </nav>}
    </footer>
  </div>;
}
