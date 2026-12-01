'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname } from '@/i18n/routing';
import type { NavSection } from '@/config/appNav';

export function useSidebarState(sections: NavSection[]) {
  const pathname = usePathname();
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set(['navigation.organization', 'admin.settings']));
  const [isMobile, setIsMobile] = useState(false);
  const prevPathname = useRef(pathname);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (prevPathname.current === pathname) return;
    prevPathname.current = pathname;
    setExpandedItems((prev) => {
      const next = new Set(prev);
      for (const section of sections) {
        for (const item of section.items) {
          if (!item.children?.length) continue;
          const anyChildActive = item.children.some((child) => child.href && (pathname === child.href || pathname.startsWith(child.href + '/')));
          if (anyChildActive) next.add(item.labelKey);
        }
      }
      return next;
    });
  }, [pathname, sections]);

  const toggleExpand = (labelKey: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      if (next.has(labelKey)) next.delete(labelKey);
      else next.add(labelKey);
      return next;
    });
  };

  return { expandedItems, isMobile, toggleExpand };
}
