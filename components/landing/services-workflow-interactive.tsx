"use client"

import * as React from "react"
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel"
import { VitalisIcon, type VitalisIconName } from "@/components/ui/vitalis-icon"
import { cn } from "@/lib/utils"

export interface WorkflowStepItem {
  num: string
  iconName: VitalisIconName
  accentClass: string
  badgeClass: string
  activeRingClass: string
  title: string
  desc: string
}

export interface ServicesWorkflowInteractiveLabels {
  selectorLabel: string
  autoPlayOn: string
  autoPlayPaused: string
  replay: string
  prevStep: string
  nextStep: string
}

const STREAM_INTERVAL_MS = 18
const STREAM_CHARS_PER_TICK = 3
const AUTO_ADVANCE_DELAY_MS = 5200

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

export function ServicesWorkflowInteractive({
  steps,
  labels,
}: {
  steps: WorkflowStepItem[]
  labels: ServicesWorkflowInteractiveLabels
}) {
  const [api, setApi] = React.useState<CarouselApi>()
  const [replayNonce, setReplayNonce] = React.useState(0)
  const [autoPlay, setAutoPlay] = React.useState(true)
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

  const activeStep = steps[activeIndex] ?? steps[0]
  const targetLength = activeStep ? activeStep.desc.length : 0
  const streamKey = `${activeIndex}-${replayNonce}`

  const visibleChars = prefersReducedMotion
    ? targetLength
    : streamProgress.key === streamKey
      ? Math.min(streamProgress.chars, targetLength)
      : 0

  React.useEffect(() => {
    if (!activeStep || prefersReducedMotion) return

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
  }, [activeStep, prefersReducedMotion, streamKey, targetLength])

  const isStreaming = !prefersReducedMotion && visibleChars < targetLength

  React.useEffect(() => {
    if (
      !api ||
      !activeStep ||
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
    activeStep,
    autoPlay,
    isPausedByInteraction,
    prefersReducedMotion,
    isStreaming,
    activeIndex,
    replayNonce,
  ])

  if (!steps.length || !activeStep) return null

  const handleSelectStep = (index: number) => {
    if (!api) return
    if (index === activeIndex) {
      setReplayNonce((n) => n + 1)
    } else {
      api.scrollTo(index)
    }
  }

  return (
    <div
      onMouseEnter={() => setIsPausedByInteraction(true)}
      onMouseLeave={() => setIsPausedByInteraction(false)}
      onFocusCapture={() => setIsPausedByInteraction(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPausedByInteraction(false)
        }
      }}
      className="space-y-4"
    >
      <div className="rounded-xl border border-border/80 bg-card/90 p-3 shadow-2xs backdrop-blur-xs sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full transition-colors",
                autoPlay && !isPausedByInteraction
                  ? "animate-pulse bg-primary"
                  : "bg-amber-500"
              )}
            />
            <span className="truncate font-mono text-xs font-medium text-muted-foreground">
              {`${activeStep.num} · ${activeStep.title}`}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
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
              disabled={isStreaming}
              aria-label={labels.replay}
              className="size-6 text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3" />
            </Button>

            <span
              aria-live="polite"
              className="px-1 font-mono text-xs text-muted-foreground tabular-nums"
            >
              {String(activeIndex + 1).padStart(2, "0")}/
              {String(steps.length).padStart(2, "0")}
            </span>

            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => api?.scrollPrev()}
              aria-label={labels.prevStep}
              className="size-6 rounded-full"
            >
              <ArrowLeft className="size-3" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => api?.scrollNext()}
              aria-label={labels.nextStep}
              className="size-6 rounded-full"
            >
              <ArrowRight className="size-3" />
            </Button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={labels.selectorLabel}
          className="mb-3 grid grid-cols-4 gap-1.5"
        >
          {steps.map((step, idx) => {
            const isActive = idx === activeIndex
            return (
              <button
                key={step.num}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectStep(idx)}
                className={cn(
                  "flex min-w-0 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:justify-start sm:px-2.5",
                  isActive
                    ? "border-primary/45 bg-background font-semibold text-foreground shadow-2xs"
                    : "border-border/60 bg-muted/30 text-muted-foreground hover:border-border hover:bg-muted/50 hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold",
                    isActive
                      ? step.badgeClass
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {step.num}
                </span>
                <span className="hidden min-w-0 truncate sm:inline">
                  {step.title}
                </span>
              </button>
            )
          })}
        </div>

        <Carousel
          setApi={setApi}
          opts={{ align: "start", loop: true }}
          className="w-full min-w-0"
        >
          <CarouselContent>
            {steps.map((step, idx) => {
              const isCurrent = idx === activeIndex
              const streamedDesc = isCurrent
                ? step.desc.slice(0, visibleChars)
                : step.desc

              return (
                <CarouselItem key={step.num} className="min-w-0">
                  <div
                    className={cn(
                      "flex flex-col gap-3 rounded-lg border border-border/70 bg-muted/20 p-3.5 sm:flex-row sm:items-start sm:p-4",
                      step.accentClass
                    )}
                  >
                    <div className="flex shrink-0 items-center gap-2.5">
                      <div
                        className={cn(
                          "flex size-9 items-center justify-center rounded-lg font-mono text-xs font-bold shadow-2xs",
                          step.badgeClass
                        )}
                      >
                        {step.num}
                      </div>
                      <VitalisIcon
                        name={step.iconName}
                        size="md"
                        active={isCurrent}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-sm font-semibold text-foreground sm:text-base">
                        {step.title}
                      </h3>

                      <div className="grid text-xs leading-relaxed text-muted-foreground sm:text-sm">
                        <p
                          aria-hidden="true"
                          className="pointer-events-none invisible col-start-1 row-start-1 select-none"
                        >
                          {step.desc}
                        </p>
                        <p className="col-start-1 row-start-1">
                          {streamedDesc}
                          {isCurrent && isStreaming && (
                            <span
                              aria-hidden="true"
                              className="ml-0.5 inline-block h-3.5 w-1 translate-y-0.5 animate-pulse rounded-xs bg-primary"
                            />
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </CarouselItem>
              )
            })}
          </CarouselContent>
        </Carousel>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {steps.map((s, idx) => {
          const isSelected = idx === activeIndex
          return (
            <Card
              key={s.num}
              onClick={() => handleSelectStep(idx)}
              className={cn(
                "cursor-pointer bg-card/85 shadow-2xs backdrop-blur-xs transition-all hover:shadow-xs",
                s.accentClass,
                isSelected && cn("ring-2", s.activeRingClass)
              )}
            >
              <CardContent className="flex flex-col space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      "flex size-8 items-center justify-center rounded-lg font-mono text-xs font-bold",
                      s.badgeClass
                    )}
                  >
                    {s.num}
                  </div>
                  <VitalisIcon
                    name={s.iconName}
                    size="md"
                    interactive
                    active={isSelected}
                  />
                </div>
                <h3 className="text-base font-semibold text-foreground lg:text-lg">
                  {s.title}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {s.desc}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
