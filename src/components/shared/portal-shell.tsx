"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Clock,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Target,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shared/logo";
import { ThemeSync } from "@/components/shared/theme-sync";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";

const ICON_MAP = {
  dashboard: LayoutDashboard,
  tasks: CheckSquare,
  planner: CalendarDays,
  focus: Clock,
  notes: FileText,
  goals: Target,
  materials: BookOpen,
  assignments: ClipboardCheck,
  analytics: BarChart3,
  notifications: Bell,
  users: Users,
  subjects: FolderKanban,
  announcements: Megaphone,
  settings: Settings,
  profile: User,
} as const;

export type NavIconName = keyof typeof ICON_MAP;

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconName;
  badgeCount?: number;
}

interface PortalShellProps {
  portalLabel: string;
  navItems: NavItem[];
  user: {
    name: string;
    email: string;
    role: string;
    themePreference: string;
  };
  profileHref: string;
  settingsHref: string;
  notificationsHref?: string;
  unreadNotifications?: number;
  children: React.ReactNode;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function PortalShell({
  portalLabel,
  navItems,
  user,
  profileHref,
  settingsHref,
  notificationsHref,
  unreadNotifications = 0,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      toast.success("Signed out safely");
      setConfirmSignOutOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const navContent = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {navItems.map((item) => {
        const Icon = ICON_MAP[item.icon];
        const isActive =
          pathname === item.href ||
          (item.href !== "/app/dashboard" &&
            item.href !== "/admin/dashboard" &&
            pathname.startsWith(`${item.href}/`));

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/75 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
            )}
          >
            <span className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </span>
            {item.badgeCount && item.badgeCount > 0 ? (
              <Badge
                variant="secondary"
                className="h-5 min-w-5 justify-center px-1.5 text-[11px] font-semibold"
              >
                {item.badgeCount > 99 ? "99+" : item.badgeCount}
              </Badge>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <ThemeSync themePreference={user.themePreference} />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-sidebar-border bg-sidebar">
        <div className="flex h-16 items-center border-b border-sidebar-border px-5">
          <Logo href={navItems[0]?.href ?? "/"} subtitle={portalLabel} />
        </div>
        {navContent()}
        <div className="border-t border-sidebar-border p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Open navigation menu"
                  />
                }
              >
                <Menu className="h-5 w-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-68 p-0 bg-sidebar">
                <div className="flex h-16 items-center border-b border-sidebar-border px-5">
                  <Logo
                    href={navItems[0]?.href ?? "/"}
                    subtitle={portalLabel}
                  />
                </div>
                {navContent(() => setMobileOpen(false))}
              </SheetContent>
            </Sheet>
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground lg:hidden">
              {portalLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {notificationsHref ? (
              <Button asChild variant="ghost" size="icon" className="relative">
                <Link
                  href={notificationsHref}
                  aria-label="Notifications"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadNotifications > 0 ? (
                    <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-primary" />
                  ) : null}
                </Link>
              </Button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="flex items-center gap-2 px-2"
                  />
                }
              >
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-sm font-medium sm:inline-block max-w-[140px] truncate">
                  {user.name}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="font-medium">{user.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={<Link href={profileHref} className="cursor-pointer" />}
                >
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link href={settingsHref} className="cursor-pointer" />}
                >
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setConfirmSignOutOpen(true)}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <ConfirmDialog
        open={confirmSignOutOpen}
        onOpenChange={setConfirmSignOutOpen}
        title="Apakah kamu yakin ingin keluar atau mengganti akun?"
        description="Sesi Anda saat ini akan diakhiri dan Anda akan diarahkan ke halaman login."
        confirmLabel="Ya, Keluar"
        loading={signingOut}
        onConfirm={handleSignOut}
      />
    </div>
  );
}
