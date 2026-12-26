import React from "react";
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription,
} from "@/components/ui/drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, MapPin, TrendingUp, Bot, Receipt, DollarSign, Calendar, ExternalLink } from "lucide-react";
import ReactMarkdown from "react-markdown";

const TASK_LABELS = {
  website_audit: "Website Audit",
  seo_analysis: "SEO Analysis",
  content_generation: "Content Calendar",
  competitor_analysis: "Competitor Analysis",
  listing_optimization: "Listing Optimization",
};

export default function DeliverableDrawer({ deliverable, open, onOpenChange, invoiceUrl }) {
  const formatDate = (d) => {
    if (!d) return "—";
    try { return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
    catch { return "—"; }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {deliverable && (
          <>
            <DrawerHeader>
              <DrawerTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                {deliverable.business_name}
              </DrawerTitle>
              <DrawerDescription>
                {deliverable.recommended_service} · {TASK_LABELS[deliverable.task_type] || deliverable.task_type || "Bot task"}
              </DrawerDescription>
            </DrawerHeader>

            {/* Job meta grid */}
            <div className="px-4 pb-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                  <TrendingUp className="h-3 w-3" /> Maturity
                </div>
                <p className="text-sm font-semibold">{deliverable.tech_maturity_score ?? 0}/100</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                  <DollarSign className="h-3 w-3" /> Value
                </div>
                <p className="text-sm font-semibold">${(deliverable.estimated_value ?? 0).toLocaleString()}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                  <Calendar className="h-3 w-3" /> Completed
                </div>
                <p className="text-sm font-semibold">{formatDate(deliverable.updated_date)}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                  <Bot className="h-3 w-3" /> Status
                </div>
                <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">
                  Completed
                </Badge>
              </div>
            </div>

            {deliverable.location && (
              <p className="px-4 pt-2 text-xs text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {deliverable.location} · {deliverable.industry}
              </p>
            )}

            {deliverable.analysis_notes && (
              <div className="px-4 pt-3">
                <p className="text-xs font-medium text-muted-foreground mb-1">Analysis Notes</p>
                <p className="text-sm text-muted-foreground leading-relaxed">{deliverable.analysis_notes}</p>
              </div>
            )}

            {/* Full deliverables rendered as markdown */}
            <div className="px-4 pt-4 pb-2">
              <p className="text-xs font-medium text-muted-foreground mb-2">Bot Deliverables</p>
            </div>
            <div className="px-4 pb-6 max-h-[45vh] overflow-y-auto">
              {deliverable.deliverables ? (
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <ReactMarkdown>{deliverable.deliverables}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No deliverables stored.</p>
              )}
            </div>

            {/* Payment link */}
            {invoiceUrl && (
              <div className="px-4 pb-6 border-t pt-4">
                <a href={invoiceUrl} target="_blank" rel="noopener noreferrer" className="block">
                  <Button className="w-full min-h-11">
                    <Receipt className="h-4 w-4 mr-2" /> Collect Payment
                    <ExternalLink className="h-3 w-3 ml-2" />
                  </Button>
                </a>
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  Payment link powered by Stripe — funds settle to your Stripe balance.
                </p>
              </div>
            )}
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}