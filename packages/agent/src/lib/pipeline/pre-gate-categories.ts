export type GroundingNeedChoice = 'skip' | 'brand_or_model_lookup' | 'missing_physical_specs';
export type RgiComplexityChoice = 'standard_fast' | 'ambiguous_notes' | 'multi_component_kit';
export type MerceologySufficiencyChoice =
  | 'sufficient_for_rgi'
  | 'missing_material'
  | 'missing_function'
  | 'missing_capacity'
  | 'opaque_code';
export type SaSectionHintChoice =
  | 'machinery_84_85'
  | 'chemicals_28_38'
  | 'metals_72_83'
  | 'plastics_39_40'
  | 'textiles_50_63'
  | 'vehicles_86_89'
  | 'instruments_90'
  | 'food_agri_01_24'
  | 'other';
export type LikelyOgaDomainChoice =
  | 'none'
  | 'telecom_conatel'
  | 'health_mpps'
  | 'agro_insai'
  | 'chemical_controlled';

export const PROHIBITED_CATEGORIES: Record<string, string> = {
  allowed: 'Normal commercial goods with no apparent import prohibition or dual-use restriction.',
  prohibited_tariff: 'Goods explicitly prohibited from import in the national tariff (e.g., narcotics, illicit weapons, counterfeit currency, hazardous waste).',
  restricted_dual_use: 'Controlled precursors, explosives, military/dual-use equipment, or sanctioned strategic goods requiring special state authorization.',
};

export const GROUNDING_NEED_CATEGORIES: Record<GroundingNeedChoice, string> = {
  skip: 'Commercial description is already clear enough for HS tariff retrieval without external web search.',
  brand_or_model_lookup: 'Contains opaque brand names, part numbers, or commercial model codes requiring web spec lookup.',
  missing_physical_specs: 'Very brief or vague description where web specs could clarify physical nature/function.',
};

export const RGI_COMPLEXITY_CATEGORIES: Record<RgiComplexityChoice, string> = {
  standard_fast: 'Single-function standard good with straightforward HS heading mapping.',
  ambiguous_notes: 'Potentially governed by tricky Chapter/Section exclusion notes, parts/accessories rules, or multi-material classification.',
  multi_component_kit: 'Set, assortment, composite machine, or multi-component kit requiring RGI 3 analysis.',
};

export const MERCEOLOGY_SUFFICIENCY_CATEGORIES: Record<MerceologySufficiencyChoice, string> = {
  sufficient_for_rgi: 'Description states enough physical nature, material, and function to attempt HS classification.',
  missing_material: 'Material composition is missing and critical to split tariff chapters (e.g., plastic vs steel vs textile).',
  missing_function: 'Primary function or industrial use is unclear.',
  missing_capacity: 'Key technical rating (power, voltage, weight, volume, or capacity) is missing.',
  opaque_code: 'Mostly an opaque SKU/part number without physical description.',
};

export const SA_SECTION_HINT_CATEGORIES: Record<SaSectionHintChoice, string> = {
  machinery_84_85: 'Machinery, mechanical appliances, electrical equipment, electronics, computers (HS Chapters 84-85).',
  chemicals_28_38: 'Chemicals, pharmaceuticals, fertilizers, cosmetics, polymers/reagents (HS Chapters 28-38).',
  metals_72_83: 'Base metals, iron, steel, aluminum, copper, tools, metal hardware (HS Chapters 72-83).',
  plastics_39_40: 'Plastics, rubber, polymers, hoses, tires, moldings (HS Chapters 39-40).',
  textiles_50_63: 'Textiles, apparel, fabrics, yarns, footwear/clothing accessories (HS Chapters 50-63).',
  vehicles_86_89: 'Vehicles, automotive parts, tractors, aircraft, ships (HS Chapters 86-89).',
  instruments_90: 'Optical, medical, measuring, precision, or laboratory instruments (HS Chapter 90).',
  food_agri_01_24: 'Live animals, food, beverages, agricultural goods (HS Chapters 01-24).',
  other: 'Any other HS chapter or mixed/uncertain domain.',
};

export const LIKELY_OGA_DOMAIN_CATEGORIES: Record<LikelyOgaDomainChoice, string> = {
  none: 'Standard commercial merchandise with no obvious special OGA permit domain.',
  telecom_conatel: 'Radio/telecom/RF/wireless/networking equipment subject to telecom homologation (CONATEL).',
  health_mpps: 'Medicines, medical devices, cosmetics, or food/supplements subject to sanitary permits (MPPS/SACS).',
  agro_insai: 'Agricultural, animal, plant, seed, or veterinary goods subject to phytosanitary permits (INSAI).',
  chemical_controlled: 'Industrial/controlled chemicals or precursors requiring state registry/permit.',
};
