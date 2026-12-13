import { Module } from "@nestjs/common";

import { UiPreferencesController } from "./presentation/ui-preferences.controller";
import { UiPreferencesService } from "./application/ui-preferences-service";
import { TenantBrandingController } from "./presentation/tenant-branding.controller";
import { TenantBrandingService } from "./application/tenant-branding-service";

/**
 * UX module (PHASE-062; CR-32): the UX Excellence & Document Design
 * family's API plane. W-210 opens it with the UI PREFERENCES self-plane
 * (the theme/numerals/density persistence — TB-01/OA-01). The later
 * waves (the master plan's ledger) extend this module: the list
 * operations (W-212…W-214), the record plane (W-216), the print studio
 * (W-218), the realtime channel (W-220), the guidance plane (W-221),
 * the locales (W-222).
 *
 * The module holds NO permission key of its own for the self-plane
 * (SESSION_ROUTES — the least-privilege floor); the admin planes
 * (ux.print-templates.manage etc.) gate their own controllers as the
 * waves land.
 */
@Module({
  controllers: [UiPreferencesController, TenantBrandingController],
  providers: [UiPreferencesService, TenantBrandingService],
})
export class UxModule {}
