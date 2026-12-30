"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { submitForm } from "@/lib/submit-form";

export default function ContactStrip() {
  const t = useTranslations("contact");
  const tForm = useTranslations("contactPage.form");
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus("sending");
    const ok = await submitForm("/api/contact", { ...data, source: "home" });
    setStatus(ok ? "success" : "error");
    if (ok) form.reset();
  }

  return (
    <section id="contact" className="bg-[var(--color-canvas)]">
      <div className="container-wide py-20 md:py-28">
        <div className="max-w-[720px] mx-auto text-center">
          <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[var(--color-accent-dark)] mb-4">
            {t("eyebrow")}
          </p>
          <h2 className="font-display italic text-[44px] md:text-[56px] leading-[1.1] tracking-tight text-[var(--color-ink)] mb-6">
            {t("heading")}
          </h2>
          <p className="text-[17px] leading-[1.65] text-[var(--color-graphite)] mb-10">
            {t("body")}
          </p>
          <form className="text-left grid gap-4 mb-6" onSubmit={onSubmit}>
            <input
              type="text"
              name="name"
              placeholder={t("fieldName")}
              required
              className="bg-white border border-[var(--color-line)] rounded-[8px] px-5 py-4 text-[16px] text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
            <input
              type="email"
              name="email"
              placeholder={t("fieldEmail")}
              required
              className="bg-white border border-[var(--color-line)] rounded-[8px] px-5 py-4 text-[16px] text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
            <textarea
              name="message"
              placeholder={t("fieldMessage")}
              required
              rows={4}
              className="bg-white border border-[var(--color-line)] rounded-[8px] px-5 py-4 text-[16px] text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
            <button
              type="submit"
              disabled={status === "sending"}
              className="inline-flex items-center justify-center px-7 py-3.5 bg-[var(--color-accent)] text-white font-medium text-[15px] rounded-full hover:bg-[var(--color-accent-dark)] transition-colors"
            >
              {status === "sending" ? tForm("sending") : t("submit")}
            </button>
            {status === "success" && (
              <p role="status" className="text-[var(--color-accent-dark)] font-medium">
                {tForm("success")}
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="text-red-700">
                {tForm("error")}
              </p>
            )}
          </form>
          <p className="text-[12px] text-[var(--color-graphite)] mb-8">{t("privacy")}</p>
          <div className="text-[14px] text-[var(--color-graphite)] flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <span>{t("altPhone")}</span>
            <span className="text-[var(--color-line)]">·</span>
            <a href={`mailto:${t("altEmail")}`} className="hover:text-[var(--color-accent-dark)]">
              {t("altEmail")}
            </a>
            <span className="text-[var(--color-line)]">·</span>
            <a
              href={`https://instagram.com/${t("altIg").replace("@", "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--color-accent-dark)]"
            >
              {t("altIg")}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
