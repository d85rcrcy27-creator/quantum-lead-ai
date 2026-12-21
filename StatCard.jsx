import React from "react";
import { Card } from "@/components/ui/card";

export default function StatCard({ label, value, sublabel, icon }) {
  return (
    <Card className="p-3 sm:p-5 flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-xs sm:text-sm text-muted-foreground font-medium">{label}</span>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      <span className="text-xl sm:text-2xl font-heading font-semibold tracking-tight">{value}</span>
      {sublabel && <span className="text-[10px] sm:text-xs text-muted-foreground">{sublabel}</span>}
    </Card>
  );
}