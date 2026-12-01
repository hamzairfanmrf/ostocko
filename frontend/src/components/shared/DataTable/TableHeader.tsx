'use client';

import { flexRender, type Table } from '@tanstack/react-table';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';

export function TableHeader<TData>({ table }: { table: Table<TData> }) {
  return (
    <thead>
      {table.getHeaderGroups().map((headerGroup) => (
        <tr key={headerGroup.id} className="border-b border-border bg-muted/50">
          {headerGroup.headers.map((header) => (
            <th
              key={header.id}
              className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider"
              style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
              onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
            >
              <div className="flex items-center gap-1">
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                {header.column.getCanSort() && (
                  <span className="ml-1">
                    {header.column.getIsSorted() === 'asc' ? <ChevronUp size={12} /> : header.column.getIsSorted() === 'desc' ? <ChevronDown size={12} /> : <ChevronsUpDown size={12} className="opacity-40" />}
                  </span>
                )}
              </div>
            </th>
          ))}
        </tr>
      ))}
    </thead>
  );
}
