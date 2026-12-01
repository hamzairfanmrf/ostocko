'use client';

import { useState } from 'react';
import { flexRender, type Table } from '@tanstack/react-table';
import { useContextMenu, ContextMenuContent } from '../ContextMenu';
import type { ContextMenuItem } from '../ContextMenu';

export function TableBody<TData>({
  table,
  onRowClick,
  getRowActions,
}: {
  table: Table<TData>;
  onRowClick?: (row: TData) => void;
  getRowActions?: (row: TData) => ContextMenuItem[];
}) {
  const rows = table.getRowModel().rows;
  const menu = useContextMenu();
  const [activeActions, setActiveActions] = useState<ContextMenuItem[] | null>(null);

  return (
    <>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className="border-b border-border hover:bg-muted/50 transition-colors"
            onClick={() => onRowClick?.(row.original)}
            onContextMenu={
              getRowActions
                ? (e) => {
                    const actions = getRowActions(row.original);
                    if (!actions.length) return;
                    e.preventDefault();
                    setActiveActions(actions);
                    menu.setPosition({ x: e.clientX, y: e.clientY });
                  }
                : undefined
            }
            onPointerDown={menu.triggerProps.onPointerDown}
            onPointerUp={menu.triggerProps.onPointerUp}
            onPointerLeave={menu.triggerProps.onPointerLeave}
          >
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id} className="px-4 py-3 text-sm">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {menu.position && activeActions && (
        <ContextMenuContent
          items={activeActions}
          position={menu.position}
          onClose={() => {
            menu.close();
            setActiveActions(null);
          }}
        />
      )}
    </>
  );
}
