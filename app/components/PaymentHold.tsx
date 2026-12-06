"use client";

import { useSession } from "next-auth/react";
import { BadgeCheck, Check, Lock, Play, ShieldCheck, Wallet } from "lucide-react";
import { paymentAccounts } from "../lib/banks";
import { naira } from "../lib/format";
import type { PaymentHold } from "../lib/types";
import { BankAccountList } from "./BankAccountList";

const dayText = (date: string) =>
  new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${date}T12:00:00+01:00`),
  );

const shortDay = (date: string) =>
  new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short" }).format(
    new Date(`${date}T12:00:00+01:00`),
  );

function Step({ n, state, icon, children }: { n: number; state: "done" | "current" | "todo"; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className={`ph-step ${state}`}>
      <span className="ph-step-dot" aria-hidden="true">
        {state === "done" ? <Check size={15} strokeWidth={3.2} /> : n}
      </span>
      <span className="ph-step-icon" aria-hidden="true">
        {icon}
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * Shown instead of "Start pick-up" while the driver is on a payment hold: they
 * paid in less than the cash they collected on Bolt. Written for a quick read:
 * one big amount, where to pay it, and what happens next.
 */
export function PaymentHoldCard({ hold }: { hold: PaymentHold }) {
  const { data: session } = useSession();
  const accounts = session?.profile ? paymentAccounts(session.profile) : [];
  const paid = hold.covered;
  const progress = hold.owed > 0 ? Math.min(1, hold.paid_since / hold.owed) : 1;
  const single = hold.days.length === 1 ? hold.days[0] : null;

  return (
    <>
      <section className={`jr-hero ph-hero ${paid ? "tone-blue" : "tone-danger"}`} aria-live="polite">
        <div className="jr-top">
          <span className="jr-eyebrow">
            {paid ? <BadgeCheck size={16} /> : <Lock size={16} />} {paid ? "Payment received" : "Pick-up locked"}
          </span>
          <span className="jr-shift">
            <i /> Off shift
          </span>
        </div>

        <h2>{paid ? "Waiting for admin to unlock you" : `Pay ${naira(hold.remaining)} to start work`}</h2>

        <p className="jr-sub">
          {paid ? (
            <>We got your {naira(hold.paid_since)}. An admin will unlock your pick-up soon. You don&apos;t need to do anything else.</>
          ) : single ? (
            <>
              On {dayText(single.variance_date)} you collected <b>{naira(single.bolt_cash)}</b> cash on Bolt, but you paid in{" "}
              <b>{naira(single.dva_amount)}</b>.
            </>
          ) : (
            <>You paid in less than the cash you collected on Bolt on {hold.days.length} days.</>
          )}
        </p>

        <div className="ph-amount">
          <span className="ph-amount-label">{paid ? "Paid" : "Amount to pay"}</span>
          <strong>{naira(paid ? hold.paid_since : hold.remaining)}</strong>
          <div className="jr-progress" aria-hidden="true">
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <small>
            Paid {naira(hold.paid_since)} of {naira(hold.owed)}
          </small>
          {hold.days.length > 1 ? (
            <ul className="ph-days">
              {hold.days.map((day) => (
                <li key={day.hold_id}>
                  <span>{shortDay(day.variance_date)}</span>
                  <b>short {naira(day.shortfall)}</b>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <ol className="ph-steps" aria-label="How to unlock your pick-up">
          <Step n={1} state={paid ? "done" : "current"} icon={<Wallet size={17} />}>
            {paid ? "You paid" : <>Pay <b>{naira(hold.remaining)}</b> into your account below</>}
          </Step>
          <Step n={2} state={paid ? "current" : "todo"} icon={<ShieldCheck size={17} />}>
            Admin checks your payment
          </Step>
          <Step n={3} state="todo" icon={<Play size={17} />}>
            Your pick-up opens. We will tell you.
          </Step>
        </ol>

        {paid ? (
          <div className="jr-wait" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        ) : null}
      </section>

      {!paid ? (
        <section className="panel ph-accounts">
          <h3 className="panel-title">
            <Wallet size={16} /> Pay into your account
          </h3>
          {accounts.length ? (
            <>
              <p className="ph-hint">Send {naira(hold.remaining)} to any of these. Tap copy to copy the number.</p>
              <BankAccountList accounts={accounts} />
            </>
          ) : (
            <p className="ph-hint">Your bank account is still being set up. Please call the office.</p>
          )}
          <p className="ph-hint small">Paid already? This page updates by itself.</p>
        </section>
      ) : null}
    </>
  );
}
