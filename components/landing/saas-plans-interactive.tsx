"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

export interface SaasPlanItem {
  key: "solo" | "clinic" | "institutional"
  iconName: VitalisIconName
  highlighted?: boolean
  accentClass: string
  checkColorClass: string
  ctaHref: string
  badge: string
  title: string
  audience: string
  deploymentMode: string
  deploymentHint: string
  features: string[]
  cta: string
}

export interface SaasPlansInteractiveLabels {
  selectorLabel: string
  autoPlayOn: string
  autoPlayPaused: string
  replay: string
  prevPlan: string
  nextPlan: string
}

const STREAM_INTERVAL_MS = 16
const STREAM_CHARS_PER_TICK = 4
const AUTO_ADVANCE_DELAY_MS = 6000

function subscribeReducedMotion(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {}
  const media = window.matchMedia("(prefers-reduced-motion: reduce)")
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function SaasPlansInteractive({
  plans,
  labels,
}: {
  plans: SaasPlanItem[]
  labels: SaasPlansInteractiveLabels
}) {
  const [api, setApi] = React.useState<CarouselApi>()
  const [replayNonce, setReplayNonce] = React.useState(0)
  const [autoPlay, setAutoPlay] = React.useState(false)
  const [isPausedByInteraction, setIsPausedByInteraction] =
    React.useState(false)
  const [streamProgress, setStreamProgress] = React.useState<{
    key: string
    chars: number
  }>({ key: "0-0", chars: 0 })

  const prefersReducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  )

  const subscribeCarousel = React.useCallback(
    (onStoreChange: () => void) => {
      if (!api) return () => {}
      api.on("select", onStoreChange)
      api.on("reInit", onStoreChange)
      return () => {
        api.off("select", onStoreChange)
        api.off("reInit", onStoreChange)
      }
    },
    [api]
  )

  const activeIndex = React.useSyncExternalStore(
    subscribeCarousel,
    () => (api ? api.selectedScrollSnap() : 0),
    () => 0
  )

  const activePlan = plans[activeIndex] ?? plans[0]
  const targetLength = activePlan ? activePlan.deploymentHint.length : 0
  const streamKey = `${activeIndex}-${replayNonce}`

  const visibleChars = prefersReducedMotion
    ? targetLength
    : streamProgress.key === streamKey
      ? Math.min(streamProgress.chars, targetLength)
      : 0

  React.useEffect(() => {
    if (!activePlan || prefersReducedMotion) return

    const timer = window.setInterval(() => {
      setStreamProgress((prev) => {
        const currentChars = prev.key === streamKey ? prev.chars : 0
        const nextChars = currentChars + STREAM_CHARS_PER_TICK
        if (nextChars >= targetLength) {
          window.clearInterval(timer)
          return { key: streamKey, chars: targetLength }
        }
        return { key: streamKey, chars: nextChars }
      })
    }, STREAM_INTERVAL_MS)

    return () => window.clearInterval(timer)
  }, [activePlan, prefersReducedMotion, streamKey, targetLength])

  const isStreaming = !prefersReducedMotion && visibleChars < targetLength

  React.useEffect(() => {
    if (
      !api ||
      !activePlan ||
      !autoPlay ||
      isPausedByInteraction ||
      prefersReducedMotion ||
      isStreaming
    ) {
      return
    }

    const timer = window.setTimeout(() => {
      api.scrollNext()
    }, AUTO_ADVANCE_DELAY_MS)

    return () => window.clearTimeout(timer)
  }, [
    api,
    activePlan,
    autoPlay,
    isPausedByInteraction,
    prefersReducedMotion,
    isStreaming,
    activeIndex,
    replayNonce,
  ])

  if (!plans.length || !activePlan) return null

  const handleSelectPlan = (index: number) => {
    if (!api) return
    if (index === activeIndex) {
      setReplayNonce((n) => n + 1)
    } else {
      api.scrollTo(index)
    }
  }

  return (
    <div className="space-y-5">
      {/* Interactive Spotlight Console (great for mobile & guided walkthroughs) */}
      <div
        onMouseEnter={() => setIsPausedByInteraction(true)}
        onMouseLeave={() => setIsPausedByInteraction(false)}
        onFocusCapture={() => setIsPausedByInteraction(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsPausedByInteraction(false)
          }
        }}
        className="rounded-xl border border-border/80 bg-muted/25 p-3 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div
            role="tablist"
            aria-label={labels.selectorLabel}
            className="flex flex-wrap items-center gap-1.5"
          >
            {plans.map((plan, idx) => {
              const isActive = idx === activeIndex
              return (
                <button
                  key={plan.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectPlan(idx)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                    isActive
                      ? "border-primary/50 bg-background text-foreground shadow-2xs"
                      : "border-border/60 bg-background/50 text-muted-foreground hover:border-border hover:text-foreground"
                  )}
                >
                  {plan.title}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setAutoPlay((v) => !v)}
              aria-pressed={autoPlay}
              className="h-6 px-2 font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              {autoPlay ? (
                <Pause className="size-3" />
              ) : (
                <Play className="size-3" />
              )}
              <span className="hidden sm:inline">
                {autoPlay ? labels.autoPlayOn : labels.autoPlayPaused}
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setReplayNonce((n) => n + 1)}
              aria-label={labels.replay}
              className="size-6 text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3" />
            </Button>

            <span className="px-1 font-mono text-xs text-muted-foreground tabular-nums">
              {String(activeIndex + 1).padStart(2, "0")}/
              {String(plans.length).padStart(2, "0")}
            </span>

            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => api?.scrollPrev()}
              aria-label={labels.prevPlan}
              className="size-6 rounded-full"
            >
              <ArrowLeft className="size-3" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => api?.scrollNext()}
              aria-label={labels.nextPlan}
              className="size-6 rounded-full"
            >
              <ArrowRight className="size-3" />
            </Button>
          </div>
        </div>

        <Carousel
          setApi={setApi}
          opts={{ align: "start", loop: true }}
          className="w-full min-w-0"
        >
          <CarouselContent>
            {plans.map((plan, idx) => {
              const isCurrent = idx === activeIndex
              const streamedHint = isCurrent
                ? plan.deploymentHint.slice(0, visibleChars)
                : plan.deploymentHint

              return (
                <CarouselItem key={plan.key} className="min-w-0">
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-border/70 bg-card p-3.5 sm:flex-row sm:items-center sm:p-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <VitalisIcon
                          name={plan.iconName}
                          size="xs"
                          active={isCurrent}
                        />
                        <span className="text-sm font-bold text-foreground">
                          {plan.title}
                        </span>
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px] uppercase"
                        >
                          {plan.badge}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs font-semibold text-foreground/90">
                        {plan.deploymentMode}
                      </p>
                      <div className="grid text-xs text-muted-foreground">
                        <p
                          aria-hidden="true"
                          className="pointer-events-none invisible col-start-1 row-start-1 select-none"
                        >
                          {plan.deploymentHint}
                        </p>
                        <p className="col-start-1 row-start-1">
                          {streamedHint}
                          {isCurrent && isStreaming && (
                            <span
                              aria-hidden="true"
                              className="ml-0.5 inline-block h-3 w-1 translate-y-0.5 animate-pulse rounded-xs bg-primary"
                            />
                          )}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={plan.ctaHref}
                      className={cn(
                        buttonVariants({
                          size: "sm",
                          variant: plan.highlighted ? "default" : "outline",
                        }),
                        "shrink-0 gap-1.5 text-xs font-semibold"
                      )}
                    >
                      <span>{plan.cta}</span>
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </div>
                </CarouselItem>
              )
            })}
          </CarouselContent>
        </Carousel>
      </div>

      {/* Full Side-by-Side Comparison Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        {plans.map((plan, idx) => {
          const isSelected = idx === activeIndex
          return (
            <Card
              key={plan.key}
              onClick={() => handleSelectPlan(idx)}
              className={cn(
                "group flex h-full cursor-pointer flex-col shadow-2xs transition-all hover:shadow-sm",
                plan.accentClass,
                plan.highlighted &&
                  "bg-linear-to-b from-primary/5 via-card to-card",
                isSelected && "ring-2 ring-primary/35"
              )}
            >
              <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <VitalisIcon
                      name={plan.iconName}
                      size="md"
                      interactive
                      active={plan.highlighted || isSelected}
                    />
                    <Badge
                      variant={plan.highlighted ? "default" : "secondary"}
                      className={cn(
                        "font-mono text-[10px] tracking-wider uppercase",
                        plan.highlighted && "bg-primary text-primary-foreground"
                      )}
                    >
                      {plan.badge}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-foreground sm:text-lg">
                      {plan.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {plan.audience}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
                    <p className="font-mono text-xs font-semibold text-foreground">
                      {plan.deploymentMode}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {plan.deploymentHint}
                    </p>
                  </div>

                  <ul className="space-y-1.5 border-t border-border/60 pt-3">
                    {plan.features.map((feat, fIdx) => (
                      <li
                        key={fIdx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90 sm:text-sm"
                      >
                        <CheckCircle2
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            plan.checkColorClass
                          )}
                          aria-hidden
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.ctaHref}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    buttonVariants({
                      size: "lg",
                      variant: plan.highlighted ? "default" : "outline",
                    }),
                    "h-10 w-full justify-center gap-1.5 text-xs font-semibold sm:text-sm",
                    plan.highlighted &&
                      "bg-primary text-primary-foreground hover:bg-primary/90"
                  )}
                >
                  <span>{plan.cta}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
