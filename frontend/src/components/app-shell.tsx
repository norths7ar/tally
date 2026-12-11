import "@/components/app-shell.css";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  FileSearch,
  UserRound,
  CheckSquare2,
  LogOut,
  PencilLine,
  Settings,
  Utensils,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCaptureSync } from "@/features/pending/use-capture-sync";
import { NavLink } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const navigation = [
  { to: "/record", label: "随手记", icon: PencilLine },
  { to: "/pending", label: "待处理", icon: CheckSquare2 },
  { to: "/ledger", label: "账目", icon: BookOpen },
  { to: "/analysis", label: "开销分析", icon: BarChart3 },
  { to: "/diet", label: "饮食记录", icon: Utensils },
  { to: "/jobs/evaluate", label: "评估 JD", icon: FileSearch },
  { to: "/jobs/library", label: "岗位库", icon: Briefcase },
  { to: "/jobs/profile", label: "求职资料", icon: UserRound },
  { to: "/settings", label: "设置", icon: Settings },
] as const;

type AppShellProps = {
  children: ReactNode;
  onLogout: () => void;
};

export function AppShell({ children, onLogout }: AppShellProps) {
  const pendingCount = useCaptureSync();
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-brand">
          <span className="app-brand-mark" aria-hidden="true">
            T
          </span>
          <span>
            Tally<small>日常，自有脉络</small>
          </span>
        </div>
        <nav className="app-navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavItem
              key={to}
              to={to}
              label={label}
              icon={<Icon size={17} />}
              count={to === "/pending" ? pendingCount : 0}
            />
          ))}
        </nav>
        <Button className="app-logout" variant="ghost" onClick={onLogout}>
          <LogOut size={16} />
          退出登录
        </Button>
      </aside>
      <div className="app-main">
        <header className="app-mobile-header">
          <span className="section-title">Tally</span>
          <Button size="sm" variant="ghost" onClick={onLogout}>
            退出
          </Button>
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
        <main className="app-content">{children}</main>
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
