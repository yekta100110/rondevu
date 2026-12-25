"use client";

import { cn } from "@coss/ui/lib/utils";
import { Reveal, triggerHaptic } from "@rondevu/ui/components/fluid";
import { CalendarIcon, CheckIcon, MessageCircleIcon, ShieldCheckIcon } from "lucide-react";
import { useState } from "react";
import type { HomeContent } from "../home-content";

function ChapterCopy({
  title,
  body,
  points,
  headingId,
}: {
  title: string;
  body: string;
  points: string[];
  headingId: string;
}) {
  return (
    <Reveal onView className="grid content-start gap-5">
      <h2 id={headingId} className="type-title-1 text-balance text-foreground">
        {title}
      </h2>
      <p className="type-body text-pretty max-w-[46ch] text-muted-foreground sm:text-[1.0625rem]">{body}</p>
      <ul className="mt-1 grid gap-2.5 border-[var(--hairline)] border-t pt-5">
        {points.map((point) => (
          <li key={point} className="type-footnote flex items-start gap-2.5 text-foreground/85">
            <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

function TeamScheduleChapter({ content }: { content: HomeContent["chapters"]["team"] }) {
  const [filter, setFilter] = useState<"all" | "pending">("all");
  const [reminded, setReminded] = useState(false);

  return (
    <section
      id={content.id}
      aria-labelledby="chapter-team-title"
      className="border-[var(--hairline)] border-t">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14 lg:py-28">
        <ChapterCopy
          title={content.title}
          body={content.body}
          points={content.points}
          headingId="chapter-team-title"
        />

        {/* 1:1 Monochrome TeamDaySchedule Slice */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111214] p-4 text-[#F4F4F2] shadow-[var(--elev-md)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-white/[0.07] border-b pb-3.5">
            <span className="font-mono text-white/65 text-xs tabular-nums">{content.dateLabel}</span>
            <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#161618] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setFilter("all");
                }}
                className={cn(
                  "tactile rounded-md px-2.5 py-1 font-medium transition-colors",
                  filter === "all" ? "bg-white/[0.12] text-[#F4F4F2]" : "text-white/50 hover:text-white"
                )}>
                {content.filterAll}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setFilter("pending");
                }}
                className={cn(
                  "tactile inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
                  filter === "pending" ? "bg-white/[0.12] text-[#F4F4F2]" : "text-white/50 hover:text-white"
                )}>
                <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                {content.filterPending}
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {content.specialists.map((spec) => {
              const slots =
                filter === "pending" ? spec.slots.filter((s) => s.status === "pending") : spec.slots;
              return (
                <div
                  key={spec.name}
                  className="flex flex-col rounded-xl border border-white/[0.07] bg-[#161618] p-3">
                  <div className="border-white/[0.06] border-b pb-2.5">
                    <p className="truncate font-semibold text-[#F4F4F2] text-xs">{spec.name}</p>
                    <p className="truncate text-[11px] text-white/45">{spec.role}</p>
                  </div>

                  <div className="mt-2.5 grid gap-2">
                    {slots.length === 0 ? (
                      <div className="rounded-lg border border-white/[0.06] border-dashed px-2.5 py-4 text-center text-[11px] text-white/30">
                        —
                      </div>
                    ) : (
                      slots.map((slot) => (
                        <div
                          key={`${spec.name}-${slot.time}`}
                          className="relative overflow-hidden rounded-lg border border-white/[0.08] bg-[#111214] px-2.5 py-2 pl-3.5">
                          <span
                            className={cn(
                              "absolute inset-y-1.5 left-1 w-[2.5px] rounded-full",
                              slot.status === "pending"
                                ? "bg-[#F59E0B]"
                                : slot.status === "completed"
                                  ? "bg-white/30"
                                  : "bg-[#F4F4F2]"
                            )}
                            aria-hidden="true"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-medium text-[#F4F4F2] text-[11px]">
                              {slot.client}
                            </span>
                            <span className="font-mono text-[10px] text-white/50 tabular-nums">
                              {slot.time}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-white/45">{slot.service}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-white/[0.07] border-t pt-3.5">
            <span className="font-mono text-[11px] text-white/50">Zeynep Arslan · 14:30 · Cilt Bakımı</span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("success");
                setReminded(true);
              }}
              className={cn(
                "tactile inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-medium text-xs transition-colors",
                reminded
                  ? "border border-white/[0.12] bg-white/[0.06] text-[#F4F4F2]"
                  : "bg-[#F4F4F2] text-[#111214] hover:bg-white"
              )}>
              {reminded ? (
                <>
                  <CheckIcon className="size-3.5 text-[#10B981]" aria-hidden="true" />
                  {content.remindedLabel}
                </>
              ) : (
                <>
                  <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                  {content.remindCta}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function CrmCashChapter({ content }: { content: HomeContent["chapters"]["crmCash"] }) {
  const [settled, setSettled] = useState(false);

  return (
    <section
      id={content.id}
      aria-labelledby="chapter-crm-title"
      className="border-[var(--hairline)] border-t">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14 lg:py-28">
        {/* 1:1 Customer Dossier + Cash Register Slice */}
        <div className="order-2 grid gap-3.5 lg:order-1">
          {/* Customer Dossier Card (/musteriler parity) */}
          <div className="rounded-2xl border border-white/[0.09] bg-[#111214] p-5 text-[#F4F4F2] shadow-[var(--elev-md)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-white/[0.07] border-b pb-3.5">
              <div>
                <p className="font-semibold text-[#F4F4F2] text-sm">{content.client.name}</p>
                <p className="mt-0.5 font-mono text-white/50 text-xs tabular-nums">{content.client.phone}</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="block text-[10px] text-white/45">{content.client.visitsLabel}</span>
                  <span className="font-mono font-semibold text-[#F4F4F2] tabular-nums">
                    {content.client.visitsValue}
                  </span>
                </div>
                <div className="h-6 w-px bg-white/[0.08]" aria-hidden="true" />
                <div>
                  <span className="block text-[10px] text-white/45">{content.client.noShowLabel}</span>
                  <span className="font-mono font-semibold text-[#F4F4F2] tabular-nums">
                    {content.client.noShowValue}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-[#161618] p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/50">{content.client.loyaltyLabel}</span>
                  <span className="font-mono font-medium text-[#F4F4F2] tabular-nums">
                    {content.client.loyaltyProgress}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full w-4/5 rounded-full bg-[#F4F4F2]" />
                </div>
                <p className="mt-2 text-[11px] text-white/60">{content.client.loyaltyReward}</p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#161618] p-3">
                <p className="text-[11px] text-white/65 leading-relaxed">{content.client.note}</p>
              </div>
            </div>
          </div>

          {/* Cash Register Strip (/kasa parity) */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111214] text-[#F4F4F2] shadow-[var(--elev-md)]">
            <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.07] sm:grid-cols-4 sm:divide-y-0">
              <div className="px-4 py-3">
                <span className="block text-[11px] text-white/45">{content.cash.incomeLabel}</span>
                <span className="mt-0.5 block font-mono font-semibold text-[#F4F4F2] text-sm tabular-nums">
                  {content.cash.incomeValue}
                </span>
              </div>
              <div className="px-4 py-3">
                <span className="block text-[11px] text-white/45">{content.cash.expenseLabel}</span>
                <span className="mt-0.5 block font-mono font-semibold text-[#F4F4F2] text-sm tabular-nums">
                  {content.cash.expenseValue}
                </span>
              </div>
              <div className="px-4 py-3">
                <span className="block text-[11px] text-white/45">{content.cash.netLabel}</span>
                <span className="mt-0.5 block font-mono font-semibold text-[#F4F4F2] text-sm tabular-nums">
                  {content.cash.netValue}
                </span>
              </div>
              <div className="px-4 py-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-white/45">
                  {!settled && <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />}
                  {content.cash.creditLabel}
                </span>
                <span className="mt-0.5 block font-mono font-semibold text-[#F4F4F2] text-sm tabular-nums">
                  {settled ? content.cash.creditSettledValue : content.cash.creditOpenValue}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-white/[0.07] border-t bg-[#161618] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-[#F4F4F2] text-xs">{content.cash.entryTitle}</p>
                <p className="truncate text-[11px] text-white/45">{content.cash.entryClient}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold text-[#F4F4F2] text-xs tabular-nums">
                  {content.cash.creditOpenValue}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("success");
                    setSettled((s) => !s);
                  }}
                  className={cn(
                    "tactile inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-medium text-xs transition-colors",
                    settled
                      ? "border border-white/[0.12] bg-white/[0.06] text-white/75"
                      : "bg-[#F4F4F2] text-[#111214] hover:bg-white"
                  )}>
                  {settled ? (
                    <>
                      <CheckIcon className="size-3.5 text-[#10B981]" aria-hidden="true" />
                      {content.cash.settledLabel}
                    </>
                  ) : (
                    content.cash.settleCta
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <ChapterCopy
            title={content.title}
            body={content.body}
            points={content.points}
            headingId="chapter-crm-title"
          />
        </div>
      </div>
    </section>
  );
}

function PublicBookingChapter({ content }: { content: HomeContent["chapters"]["publicBooking"] }) {
  const otpDigits = ["4", "8", "2", "9", "1", "6"];

  return (
    <section
      id={content.id}
      aria-labelledby="chapter-public-title"
      className="border-[var(--hairline)] border-t">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14 lg:py-28">
        <ChapterCopy
          title={content.title}
          body={content.body}
          points={content.points}
          headingId="chapter-public-title"
        />

        <div className="grid gap-3.5 sm:grid-cols-2">
          {/* Public Page + 6-Digit SMS OTP */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#141416] p-5 text-[#F4F4F2] shadow-[var(--elev-md)]">
            <div>
              <div className="flex items-center justify-between gap-2 border-white/[0.07] border-b pb-3">
                <span className="truncate font-semibold text-xs">{content.businessName}</span>
                <span className="font-mono text-[10px] text-white/45">{content.url}</span>
              </div>

              <div className="mt-3.5 rounded-xl border border-white/[0.08] bg-[#111214] p-3">
                <p className="font-medium text-xs">{content.serviceName}</p>
                <p className="mt-1 font-mono text-[11px] text-[#10B981] tabular-nums">{content.slotLabel}</p>
              </div>

              <div className="mt-4">
                <span className="block font-medium text-[11px] text-white/55">{content.otpLabel}</span>
                <div className="mt-2 grid grid-cols-6 gap-1.5" aria-hidden="true">
                  {otpDigits.map((digit, idx) => (
                    <div
                      key={`${digit}-${idx}`}
                      className="grid h-10 place-items-center rounded-lg border border-[#10B981]/50 bg-[#111214] font-mono font-semibold text-[#F4F4F2] text-sm tabular-nums">
                      {digit}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#10B981]/25 bg-[#10B981]/[0.08] px-3 py-2 text-[#10B981] text-[11px]">
              <ShieldCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{content.otpVerified}</span>
            </div>
          </div>

          {/* Calendar Sync Status */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#111214] p-5 text-[#F4F4F2] shadow-[var(--elev-md)]">
            <div>
              <div className="flex items-center gap-2 border-white/[0.07] border-b pb-3">
                <CalendarIcon className="size-3.5 text-white/60" aria-hidden="true" />
                <span className="font-semibold text-xs">{content.calendarsTitle}</span>
              </div>

              <div className="mt-3 divide-y divide-white/[0.07] rounded-xl border border-white/[0.07] bg-[#161618]">
                {content.calendars.map((cal) => (
                  <div key={cal.name} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-[#F4F4F2]">{cal.name}</span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-white/65">
                      <span className="size-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                      {cal.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-4 rounded-xl border border-white/[0.07] bg-[#161618] p-3 text-[11px] text-white/60 leading-relaxed">
              {content.blockedNote}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ProductChapters({ content }: { content: HomeContent["chapters"] }) {
  return (
    <div>
      <TeamScheduleChapter content={content.team} />
      <CrmCashChapter content={content.crmCash} />
      <PublicBookingChapter content={content.publicBooking} />
    </div>
  );
}
