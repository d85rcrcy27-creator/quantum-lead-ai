import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, Briefcase, Vault as VaultIcon, Settings as SettingsIcon, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/engagements", label: "Engagements", icon: Briefcase },
  { to: "/vault", label: "Vault", icon: VaultIcon },
  { to: "/concierge", label: "Concierge", icon: Sparkles },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 border-t bg-background/95 backdrop-blur select-none"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-center justify-around h-14 max-w-2xl mx-auto">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/dashboard"}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-h-11 min-w-11 px-4 rounded-lg text-xs transition-colors select-none",
                isActive ? "text-foreground font-medium" : "text-muted-foreground"
              )
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}