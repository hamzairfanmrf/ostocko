'use client';

import { MoreHorizontal } from 'lucide-react';
import { useContextMenu, ContextMenuContent } from '../ContextMenu';
import type { ContextMenuItem } from '../ContextMenu';

export function ActionMenuCell({ actions }: { actions: ContextMenuItem[] }) {
  const menu = useContextMenu();
  if (!actions.length) return null;
  return (
    <>
      <button
        className="p-1.5 rounded-md hover:bg-muted"
        onClick={(e) => {
          e.stopPropagation();
          menu.setPosition({ x: (e as React.MouseEvent).clientX, y: (e as React.MouseEvent).clientY });
        }}
        onPointerDown={menu.triggerProps.onPointerDown}
      >
        <MoreHorizontal size={14} />
      </button>
      {menu.position && <ContextMenuContent items={actions} position={menu.position} onClose={menu.close} />}
    </>
  );
}
