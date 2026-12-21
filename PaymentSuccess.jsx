const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CheckCircle, Clock, Loader2 } from "lucide-react";

export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const paymentType = params.get("type");
  const [verification, setVerification] = useState({ status: "checking", verified: false, reason: "", amount: null, releaseQueued: false });

  useEffect(() => {
    let active = true;
    if (!sessionId) {
      setVerification({
        status: "pending",
        verified: false,
        reason: "This return link does not include a Stripe checkout reference. Check your receipt or contact the agency before assuming payment cleared.",
        amount: null,
        releaseQueued: false,
      });
      return () => { active = false; };
    }

    db.functions.invoke("verifyCheckoutSession", { session_id: sessionId })
      .then((res) => {
        if (!active) return;
        const data = res.data || {};
        setVerification({
          status: data.verified ? "paid" : "pending",
          verified: data.verified === true,
          reason: data.reason || "",
          amount: data.amount_paid,
          releaseQueued: data.release_queued === true,
        });
      })
      .catch(() => {
        if (active) setVerification({
          status: "pending",
          verified: false,
          reason: "We could not confirm the payment with Stripe yet. Please wait for the receipt or contact the agency.",
          amount: null,
          releaseQueued: false,
        });
      });

    return () => { active = false; };
  }, [sessionId]);

  const isDownPayment = paymentType === "down_payment";
  const isChecking = verification.status === "checking";

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-8 safe-top">
      <div className="max-w-lg w-full text-center space-y-6">
        <div className="flex justify-center">
          <div className={`rounded-full p-4 ${verification.verified ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-amber-100 dark:bg-amber-900/30"}`}>
            {isChecking
              ? <Loader2 className="h-12 w-12 animate-spin text-muted-foreground" />
              : verification.verified
                ? <CheckCircle className="h-12 w-12 text-emerald-600" />
                : <Clock className="h-12 w-12 text-amber-600" />}
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-heading font-bold">
            {isChecking ? "Verifying payment" : verification.verified ? "Payment verified" : "Payment awaiting confirmation"}
          </h1>
          <p className="text-muted-foreground mt-2">
            {isChecking
              ? "Checking the transaction directly with Stripe."
              : verification.verified
                ? isDownPayment
                  ? "Stripe confirms your deposit has cleared. Work can now begin."
                  : verification.releaseQueued
                    ? "Stripe confirms your final payment has cleared. The deliverable release is now being processed."
                    : "Stripe confirms your payment has cleared. The project status is being reconciled."
                : verification.reason || "A return to this page is not proof of payment. Work will not start until Stripe confirms the deposit."}
          </p>
        </div>

        {verification.verified && verification.amount != null && (
          <div className="rounded-lg border bg-card p-4 text-left">
            <div className="flex justify-between">
              <span className="text-muted-foreground text-sm">Verified amount</span>
              <span className="font-semibold text-sm">${Number(verification.amount).toLocaleString("en-US", { style: "currency", currency: "USD" })}</span>
            </div>
            <div className="flex justify-between mt-2">
              <span className="text-muted-foreground text-sm">Payment type</span>
              <span className="font-medium text-sm">{isDownPayment ? "Deposit" : "Final payment"}</span>
            </div>
          </div>
        )}

        {!verification.verified && !isChecking && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-4">
            <p className="text-sm text-amber-800 dark:text-amber-200">
              Do not submit another payment solely because this page is pending. Check your Stripe receipt or contact the agency to avoid duplicate charges.
            </p>
          </div>
        )}

        <Link
          to="/"
          className="inline-flex items-center justify-center min-h-11 px-6 py-2 rounded-md border border-input text-sm font-medium hover:bg-accent"
        >
          Back to Home
        </Link>

        <p className="text-xs text-muted-foreground">
          Payment status is checked against Stripe. The browser return page alone never marks an invoice paid or starts a job.
        </p>
      </div>
    </div>
  );
}
