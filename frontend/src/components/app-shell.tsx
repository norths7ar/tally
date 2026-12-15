import { Brand } from "@/components/brand";
import "@/components/app-shell.css";
import {
  BarChart3,
  Wallet,
  Briefcase,
  FileSearch,
  UserRound,
  Inbox,
  SquarePen,
  Settings,
  Utensils,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCaptureSync } from "@/features/pending/use-capture-sync";
import { NavLink, useLocation } from "react-router-dom";

import { cn } from "@/lib/utils";

const navigation = [
  { to: "/record", label: "随手记", icon: SquarePen },
  { to: "/pending", label: "待处理", icon: Inbox },
  { to: "/ledger", label: "账目", icon: Wallet },
  { to: "/analysis", label: "开销分析", icon: BarChart3 },
  { to: "/diet", label: "饮食记录", icon: Utensils },
  { to: "/jobs/evaluate", label: "评估 JD", icon: FileSearch },
  { to: "/jobs/library", label: "岗位库", icon: Briefcase },
  { to: "/jobs/profile", label: "求职资料", icon: UserRound },
  { to: "/settings", label: "设置", icon: Settings },
] as const;

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const pendingCount = useCaptureSync();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Brand />
        <nav className="app-navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavItem
              key={to}
              to={to}
              label={label}
              icon={<Icon size={20} />}
              count={to === "/pending" ? pendingCount : 0}
            />
          ))}
        </nav>
      </aside>
      <div className="app-main">
        <header className="app-mobile-header">
          <Brand />
        </header>
        <nav aria-label="页面导航" className="app-mobile-navigation">
          {navigation.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                cn("app-mobile-link", isActive ? "navigation-selected" : "navigation-label")
              }
            >
              {label}
              {to === "/pending" && pendingCount > 0 && (
                <span className="navigation-count" aria-label={`${pendingCount} 项待处理`}>
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <main
          key={pathname.split("/")[1]}
          className={cn("app-content", pathname.startsWith("/jobs/") && "app-content-wide")}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

function NavItem({
  to,
  icon,
  label,
  count = 0,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  count?: number;
}) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn("app-navigation-link", isActive ? "navigation-selected" : "navigation-idle")
      }
    >
      {icon}
      {label}
      {count > 0 && (
        <span className="navigation-count" aria-label={`${count} 项待处理`}>
          {count}
        </span>
      )}
    </NavLink>
  );
}
