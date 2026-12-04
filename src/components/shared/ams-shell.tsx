"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ScrollText,
  Settings,
  User,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { signOut } from "@/lib/auth-client";
import { toProtectedFileUrl } from "@/lib/file-url";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shared/logo";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const ICONS = {
  dashboard: LayoutDashboard,
  assignments: ClipboardCheck,
  grades: BookOpen,
  analytics: BarChart3,
  profile: User,
  achievements: Award,
  schedule: CalendarDays,
  notifications: Bell,
  history: History,
  classes: GraduationCap,
  announcements: Megaphone,
  students: Users,
  teachers: UserCheck,
  academics: FolderKanban,
  rooms: Building2,
  reports: FileSpreadsheet,
  logs: ScrollText,
  settings: Settings,
} as const;

export type AmsIconName = keyof typeof ICONS;

export interface AmsNavItem {
  label: string;
  href: string;
  icon: AmsIconName;
  badgeCount?: number;
}

interface AmsShellProps {
  role: "STUDENT" | "TEACHER" | "SUPER_ADMIN";
  portalLabel: string;
  homeHref: string;
  profileHref: string;
  notificationsHref?: string;
  unreadCount?: number;
  user: {
    name: string;
    email: string;
    image?: string | null;
    subtitle?: string;
  };
  navItems: AmsNavItem[];
  children: React.ReactNode;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function formatSegment(seg: string) {
  return seg
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AmsShell({
  role,
  portalLabel,
  homeHref,
  profileHref,
  notificationsHref,
  unreadCount = 0,
  user,
  navItems,
  children,
}: AmsShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const segments = pathname.split("/").filter(Boolean);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      toast.success("Berhasil keluar dari sistem");
      setConfirmSignOutOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const renderNav = (onClickItem?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {navItems.map((item) => {
        const Icon = ICONS[item.icon];
        const isActive =
          pathname === item.href ||
          (item.href !== homeHref && pathname.startsWith(`${item.href}/`));

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClickItem}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                : "font-medium text-foreground/75 hover:bg-sidebar-accent/55 hover:text-foreground"
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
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
    <div
      data-role-theme={role}
      className="min-h-screen flex bg-background text-foreground"
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-sidebar-border bg-sidebar">
        <div className="flex h-16 items-center border-b border-sidebar-border px-5">
          <Logo href={homeHref} subtitle={portalLabel} />
        </div>
        {renderNav()}
        <div className="border-t border-sidebar-border p-3.5">
          <Link
            href={profileHref}
            className="flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-sidebar-accent/50 transition-colors"
          >
            <Avatar className="h-8 w-8">
              {user.image ? (
                <AvatarImage src={user.image} alt={user.name} />
              ) : null}
              <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user.subtitle ?? user.email}
              </p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Buka navigasi"
                  />
                }
              >
                <Menu className="h-5 w-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-68 p-0 bg-sidebar">
                <div className="flex h-16 items-center border-b border-sidebar-border px-5">
                  <Logo href={homeHref} subtitle={portalLabel} />
                </div>
                {renderNav(() => setMobileOpen(false))}
              </SheetContent>
            </Sheet>

            {/* Breadcrumbs */}
            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground truncate"
            >
              <span className="font-medium text-foreground/70">
                {portalLabel}
              </span>
              {segments.slice(1).map((seg, idx) => (
                <span key={`${seg}-${idx}`} className="flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70" />
                  <span
                    className={
                      idx === segments.slice(1).length - 1
                        ? "font-medium text-foreground"
                        : ""
                    }
                  >
                    {seg.length > 18 ? "Detail" : formatSegment(seg)}
                  </span>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {notificationsHref ? (
              <Button asChild variant="ghost" size="icon" className="relative">
                <Link href={notificationsHref} aria-label="Notifikasi">
                  <Bell className="h-4.5 w-4.5" />
                  {unreadCount > 0 ? (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />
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
                  {user.image ? (
                    <AvatarImage src={toProtectedFileUrl(user.image)} alt={user.name} />
                  ) : null}
                  <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:flex flex-col items-start text-left leading-tight">
                  <span className="text-xs font-semibold max-w-[140px] truncate">
                    {user.name}
                  </span>
                  <span className="text-[11px] text-muted-foreground max-w-[140px] truncate">
                    {user.subtitle ?? portalLabel}
                  </span>
                </div>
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
                  Profil &amp; Akun
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setConfirmSignOutOpen(true)}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Keluar / Ganti Akun
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      <ConfirmDialog
        open={confirmSignOutOpen}
        onOpenChange={setConfirmSignOutOpen}
        title="Apakah kamu yakin ingin keluar atau mengganti akun?"
        description={`Sesi Anda saat ini (${user.email}) akan diakhiri dan Anda akan diarahkan ke halaman login.`}
        confirmLabel="Ya, Keluar"
        loading={signingOut}
        onConfirm={handleSignOut}
      />
    </div>
  );
}
