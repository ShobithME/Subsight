import type { Validator } from "@/types/validation";
import { XMLValidator } from "@/validators/xml-validator";
import { TimingValidator } from "@/validators/timing-validator";
import { StyleValidator } from "@/validators/style-validator";
import { MetadataValidator } from "@/validators/metadata-validator";
import { RegionValidator } from "@/validators/region-validator";
import { SafeSpaceValidator } from "@/validators/safe-space-validator";

/**
 * Every validator the platform runs, in execution order.
 *
 * To add a new validator:
 *   1. Implement the `Validator` interface in its own file here.
 *   2. Import and add an instance to this array.
 * Nothing else in the app needs to change — `ValidationService`
 * (see `services/validation-service.ts`) iterates this list
 * generically, and the UI renders whatever `ValidationResult[]`
 * comes back.
 */
export const VALIDATOR_REGISTRY: readonly Validator[] = [
  new XMLValidator(),
  new TimingValidator(),
  new StyleValidator(),
  new MetadataValidator(),
  new RegionValidator(),
  new SafeSpaceValidator(),
];
