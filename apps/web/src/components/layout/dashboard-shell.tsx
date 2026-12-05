'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  ShieldAlertIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BrandMark } from '@/components/brand-mark';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { webApi } from '@/lib/client-api';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SessionUser } from '@/types/api';

interface DashboardShellProps {
  user: SessionUser;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboardIcon },
  { href: '/tasks', label: 'Tasks', icon: ClipboardListIcon },
  { href: '/escalations', label: 'Escalations', icon: AlertTriangleIcon, showOpenBadge: true },
  { href: '/documents', label: 'Knowledge Base', icon: BookOpenIcon },
  { href: '/team', label: 'Team', icon: UsersIcon },
  { href: '/copilot', label: 'Copilot Sandbox', icon: SparklesIcon },
];

export function DashboardShell({ user, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openEscalations, setOpenEscalations] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    void webApi
      .getEscalations({ status: 'OPEN', limit: 100 })
      .then((list) => {
        if (!cancelled) setOpenEscalations(list.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function handleLogout(allDevices: boolean) {
    try {
      if (allDevices) {
        await webApi.logoutAll();
        toast.success('All active sessions have been signed out.');
      } else {
        await webApi.logout();
      }
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <nav className="flex flex-col gap-1 px-3">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-foreground ring-1 ring-border'
                  : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn('size-4', isActive ? 'text-primary' : 'text-muted-foreground')}
                />
                {item.label}
              </span>
              {item.showOpenBadge && openEscalations > 0 ? (
                <Badge
                  variant="outline"
                  className="border-status-danger/40 bg-status-danger/15 font-mono text-xs text-status-danger tabular-nums"
                >
                  {openEscalations}
                </Badge>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  const orgName = user.organization?.name ?? 'Organization';

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Command Rail */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-16 items-center px-5">
          <BrandMark subtitle={orgName} />
        </div>
        <Separator />
        <div className="flex-1 overflow-y-auto py-4">{renderNavLinks()}</div>
        <Separator />
        <div className="p-3">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" className="h-auto w-full justify-start gap-3 px-2.5 py-2" />
              }
            >
              <Avatar className="size-8">
                <AvatarFallback className="bg-secondary font-mono text-xs text-primary">
                  {initialsOf(user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col text-left">
                <span className="truncate text-sm font-medium text-foreground">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{orgName}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void handleLogout(false)}>
                  <LogOutIcon />
                  Sign out
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => void handleLogout(true)}
                >
                  <ShieldAlertIcon />
                  Sign out all devices
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex h-14 items-center justify-between border-b border-border bg-sidebar px-4 md:hidden">
          <BrandMark compact />
          <span className="truncate px-3 text-sm font-medium text-foreground">{orgName}</span>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open navigation" />}>
              <MenuIcon />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetHeader className="border-b border-sidebar-border px-5 py-4">
                <SheetTitle>
                  <BrandMark subtitle={orgName} />
                </SheetTitle>
              </SheetHeader>
              <div className="flex flex-1 flex-col justify-between py-4">
                {renderNavLinks(() => setMobileOpen(false))}
                <div className="flex flex-col gap-2 border-t border-sidebar-border px-4 pt-4">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground">{user.name}</span>
                    <span className="text-xs text-muted-foreground">{user.email}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleLogout(false)}
                    className="justify-start"
                  >
                    <LogOutIcon data-icon="inline-start" />
                    Sign out
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
