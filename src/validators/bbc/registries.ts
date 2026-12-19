/**
 * Registry values copied from bbc/ttml-validator.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import roleRegistry from "@/validators/bbc/registries/role.json";
import descTypeRegistry from "@/validators/bbc/registries/descType.json";
import contentDescriptorRegistry from "@/validators/bbc/registries/content-descriptor.json";

function valuesOf(registry: { values: Array<{ value: string }> }): Set<string> {
  return new Set(registry.values.map((entry) => entry.value));
}

export const ROLE_VALUES = valuesOf(roleRegistry);
export const DESC_TYPE_VALUES = valuesOf(descTypeRegistry);
export const CONTENT_DESCRIPTOR_VALUES = valuesOf(contentDescriptorRegistry);

export const ROLE_USER_PREFIX = "x-";
export const DESC_TYPE_USER_PREFIX = "x-";
export const CONTENT_DESCRIPTOR_USER_PREFIX = "x-";
