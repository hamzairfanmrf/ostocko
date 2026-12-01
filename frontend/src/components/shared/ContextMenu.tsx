'use client';

import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  destructive?: boolean;
}

// ---------------------------------------------------------------------------
// Hook — attach to any element (tr, div, button, etc.)
// ---------------------------------------------------------------------------
export function useContextMenu() {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback(() => setPosition(null), []);

  const triggerProps = {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      window.dispatchEvent(new Event('close-context-menus'));
      if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
      setPosition({ x: e.clientX, y: e.clientY });
    },
    onPointerDown: () => {
      longPressTimer.current = setTimeout(() => {
        longPressTimer.current = null;
        setPosition({ x: 0, y: 0 });
      }, 600);
    },
    onPointerUp: () => {
      if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
    },
    onPointerLeave: () => {
      if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
    },
  };

  useEffect(() => {
    if (!position) return;
    const handler = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      close();
    };
    document.addEventListener('click', handler);
    document.addEventListener('keydown', handler);
    window.addEventListener('close-context-menus', close);
    return () => {
      document.removeEventListener('click', handler);
      document.removeEventListener('keydown', handler);
      window.removeEventListener('close-context-menus', close);
    };
  }, [position, close]);

  return { position, close, triggerProps, setPosition };
}

// ---------------------------------------------------------------------------
// Floating menu content (rendered via portal)
// ---------------------------------------------------------------------------
export function ContextMenuContent({
  items,
  position,
  onClose,
}: {
  items: ContextMenuItem[];
  position: { x: number; y: number };
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [adjusted, setAdjusted] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (position.x === 0 && position.y === 0) return;
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    let left = position.x;
    let top = position.y;
    if (left + rect.width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - rect.width - margin);
    }
    if (top + rect.height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - rect.height - margin);
    }
    if (left !== position.x || top !== position.y) {
      setAdjusted({ left, top });
    }
  }, [position]);

  // centered long-press menu on mobile
  if (position.x === 0 && position.y === 0) {
    return createPortal(
      <div
        className="fixed z-[9999] bg-card border border-border rounded-card shadow-lg py-1 w-max max-w-[calc(100vw-24px)] min-w-[140px]"
        style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto' } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        {items.map((item, i) => (
          <button
            key={i}
            className={`w-full text-left px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${
              item.destructive ? 'text-destructive hover:bg-destructive/10' : 'text-foreground hover:bg-muted/50'
            }`}
            onClick={() => { item.onClick(); onClose(); }}
          >
            {item.label}
          </button>
        ))}
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-[9999] bg-card border border-border rounded-card shadow-lg py-1 w-max max-w-[calc(100vw-16px)] min-w-[140px]"
      style={{ left: adjusted?.left ?? position.x, top: adjusted?.top ?? position.y, maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto' } as React.CSSProperties}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, i) => (
        <button
          key={i}
          className={`w-full text-left px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${
            item.destructive ? 'text-destructive hover:bg-destructive/10' : 'text-foreground hover:bg-muted/50'
          }`}
          onClick={() => { item.onClick(); onClose(); }}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Convenience wrapper (for divs, buttons — not for tr elements)
// ---------------------------------------------------------------------------
export function ContextMenu({
  items,
  children,
  className,
}: {
  items: ContextMenuItem[];
  children: ReactNode;
  className?: string;
}) {
  const { position, close, triggerProps } = useContextMenu();
  return (
    <span className={className} {...triggerProps} style={{ display: 'contents' }}>
      {children}
      {position && <ContextMenuContent items={items} position={position} onClose={close} />}
    </span>
  );
}
