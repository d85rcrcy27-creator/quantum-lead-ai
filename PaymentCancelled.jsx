import React from "react";
import { useSearchParams, Link } from "react-router-dom";
import { XCircle } from "lucide-react";

export default function PaymentCancelled() {
  const [params] = useSearchParams();
  const engagementId = params.get("engagement");

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-8 safe-top">
      <div className="max-w-lg w-full text-center space-y-6">
        <div className="flex justify-center">
          <div className="rounded-full bg-red-100 dark:bg-red-900/30 p-4">
            <XCircle className="h-12 w-12 text-red-600" />
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-heading font-bold">Payment Cancelled</h1>
          <p className="text-muted-foreground mt-2">
            Your payment was not completed. No charge has been made.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {engagementId && (
            <Link
              to="/engagements"
              className="inline-flex items-center justify-center min-h-11 px-6 py-2 rounded-md bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90"
            >
              Try Again
            </Link>
          )}
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-11 px-6 py-2 rounded-md border border-input text-sm font-medium hover:bg-accent"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}