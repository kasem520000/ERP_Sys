"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-16 — the product tours): the HOME tour
 * — the dashboard's own five steps composed over the generic
 * spotlight engine (welcome → the main navigation → the theme toggle
 * → the notification bell → the help widget + what's new). The steps
 * target STABLE selectors only (the nav landmark, the surfaces' own
 * data-testid hooks); a missing target degrades to the centered card
 * (the engine's own law). The tour auto-starts ONCE per user (the
 * erp.tour.home.state persistence) and the help center's replay door
 * re-arms it honestly.
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { ProductTour, type TourStep } from "./product-tour";

export const HOME_TOUR_KEY = "home";

export function HomeTour({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const steps: readonly TourStep[] = [
    {
      title: d.tourHomeWelcomeTitle,
      body: d.tourHomeWelcomeBody,
    },
    {
      target: "nav",
      title: d.tourHomeNavTitle,
      body: d.tourHomeNavBody,
    },
    {
      target: '[data-testid="theme-toggle"]',
      title: d.tourHomeThemeTitle,
      body: d.tourHomeThemeBody,
    },
    {
      target: '[data-testid="notification-bell"]',
      title: d.tourHomeBellTitle,
      body: d.tourHomeBellBody,
    },
    {
      target: '[data-testid="help-widget"]',
      title: d.tourHomeHelpTitle,
      body: d.tourHomeHelpBody,
    },
  ];
  return <ProductTour locale={locale} tourKey={HOME_TOUR_KEY} steps={steps} />;
}
