"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import { config } from "@/lib/config";
import { DAYS, ROOM_NAME, SLOT_MINUTES } from "./data";
import { formatDateRangeShort, hoursByDay } from "./logic";

// Color de marca del evento (el primario del tema). La página es siempre clara: los logos y la bandera van sobre blanco.
const BLUE = "var(--app-primary, #003580)";
const INK = "#0f172a";
const MUTED = "#64748b";

const LANDING = config.landing;
const ACCENT = config.theme.colors.accent;
const YEAR = DAYS[0].slice(0, 4);

/**
 * Página de inicio, antes del ingreso: la identidad del evento como protagonista (la bandera de Finlandia o los logos
 * de la feria y la empresa, según la configuración), los datos del evento y un único botón para entrar.
 * Las animaciones quedan quietas si el sistema pide menos movimiento.
 */
export function Landing() {
  const hours = hoursByDay();
  const facts: [string, string[]][] = [
    ["Fechas", [`${formatDateRangeShort(DAYS[0], DAYS[DAYS.length - 1])} ${YEAR}`]],
    ["Horario", hours.map((h) => (h.label ? `${h.label} · ${h.hours}` : h.hours))],
    ["Reuniones", [`${SLOT_MINUTES} minutos`]],
    ["Lugar", [ROOM_NAME]],
  ];
  const description = LANDING.description.replace("{minutes}", String(SLOT_MINUTES)).replace("{days}", String(DAYS.length));

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white" style={{ color: INK }}>
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5 sm:px-10">
          <div className="flex items-center gap-3">
            {LANDING.visual.kind === "flag" ? (
              <Flag className="h-6 w-auto" animate={false} />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-[9px] text-sm font-semibold text-white"
                style={{ background: BLUE }}
                aria-hidden="true"
              >
                {config.logoText}
              </span>
            )}
            <span className="text-[15px] font-semibold tracking-tight">{config.name}</span>
          </div>
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-[10px] border px-4 text-sm font-semibold transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ borderColor: BLUE, color: BLUE, outlineColor: BLUE }}
          >
            Ingresar
          </Link>
        </header>

        <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 pb-12 sm:px-10 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="order-last flex flex-col gap-7 lg:order-first">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.5 }}
              className="text-xs font-semibold tracking-[0.18em]"
              style={{ color: BLUE }}
            >
              {config.subtitle.toUpperCase()}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.6 }}
              className="text-[40px] leading-[1.05] font-normal tracking-tight sm:text-[54px] lg:text-[60px]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {LANDING.headline}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.75 }}
              className="max-w-md text-base leading-relaxed sm:text-lg"
              style={{ color: MUTED }}
            >
              {description}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.9 }}
              className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5"
            >
              <Link
                href="/login"
                className="inline-flex h-12 items-center gap-2 rounded-[12px] px-7 text-[15px] font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ background: BLUE, outlineColor: BLUE }}
              >
                Ingresar a la agenda
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
              {LANDING.access && (
                <span className="text-sm" style={{ color: MUTED }}>
                  {LANDING.access}
                </span>
              )}
            </motion.div>
          </div>

          <div className="order-first lg:order-last">
            {LANDING.visual.kind === "flag" ? (
              <Flag className="mx-auto w-full max-w-[560px] drop-shadow-[0_24px_48px_rgba(0,53,128,0.18)]" animate />
            ) : (
              <LogosPanel logos={LANDING.visual.logos} />
            )}
          </div>
        </main>

        <footer className="mx-auto w-full max-w-6xl px-6 pb-8 sm:px-10">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-6 sm:grid-cols-4" style={{ borderColor: BLUE }}>
            {facts.map(([label, values]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="text-[11px] font-semibold tracking-[0.12em] uppercase" style={{ color: MUTED }}>
                  {label}
                </dt>
                {values.map((value) => (
                  // Guion sin salto de línea: "2-C06" o "N-642" no se parten en dos renglones en celular.
                  <dd key={value} className="text-[15px] font-medium">
                    {value.replaceAll("-", "‑")}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
          {config.companies.length > 1 && (
            <p className="mt-6 text-xs tracking-wide" style={{ color: MUTED }}>
              {config.companies.map((c) => c.name).join("  ·  ")}
            </p>
          )}
        </footer>
      </div>
    </MotionConfig>
  );
}

/** Logos del evento y de la empresa en una tarjeta blanca, uno sobre otro con una línea fina entre ambos. */
function LogosPanel({ logos }: { logos: { src: string; alt: string; width: number; height: number }[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto flex w-full max-w-[520px] flex-col items-center overflow-hidden rounded-[28px] border bg-white px-8 py-10 shadow-[0_24px_48px_rgba(32,56,88,0.12)] sm:px-12 sm:py-14"
      style={{ borderColor: "#e2e8f0" }}
    >
      {/* Franja de color arriba de la tarjeta */}
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.8, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-0 top-0 h-1.5 origin-left"
        style={{ background: ACCENT ? `linear-gradient(90deg, ${BLUE} 0 72%, ${ACCENT} 72% 100%)` : BLUE }}
      />
      {logos.map((logo, index) => (
        <motion.div
          key={logo.src}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35 + index * 0.2 }}
          className="flex w-full flex-col items-center"
        >
          {index > 0 && <span aria-hidden="true" className="my-8 h-px w-24" style={{ background: "#cbd5e1" }} />}
          <Image
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={logo.height}
            priority
            className={index === 0 ? "h-auto w-full max-w-[400px]" : "h-auto w-full max-w-[220px]"}
          />
        </motion.div>
      ))}
    </motion.div>
  );
}

/**
 * Bandera de Finlandia: fondo blanco y cruz nórdica azul (proporción 18:11, cruz de 3 de ancho). Con `animate`,
 * primero baja la barra vertical y después cruza la horizontal.
 */
function Flag({ className, animate }: { className?: string; animate: boolean }) {
  const grow = (axis: "x" | "y", delay: number) =>
    animate
      ? {
          initial: axis === "y" ? { scaleY: 0 } : { scaleX: 0 },
          animate: axis === "y" ? { scaleY: 1 } : { scaleX: 1 },
          transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
          style: { transformBox: "fill-box" as const, transformOrigin: axis === "y" ? "top" : "left" },
        }
      : {};

  return (
    <svg viewBox="0 0 18 11" role="img" aria-label="Bandera de Finlandia" className={className}>
      <rect width="18" height="11" rx="0.45" fill="#ffffff" />
      <rect x="0.12" y="0.12" width="17.76" height="10.76" rx="0.38" fill="none" stroke={BLUE} strokeWidth="0.24" />
      <motion.rect x="5" y="0.12" width="3" height="10.76" fill={BLUE} {...grow("y", 0.1)} />
      <motion.rect x="0.12" y="4" width="17.76" height="3" fill={BLUE} {...grow("x", 0.45)} />
    </svg>
  );
}
