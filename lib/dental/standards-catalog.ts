/**
 * @file standards-catalog.ts
 * @description WHO ICD-10-DA (12 core dental diagnosis codes) and 11 Ricketts
 * international cephalometric norms, synced 1:1 with Vitalis Android.
 */

export interface Icd10DentalCode {
  code: string
  titleEn: string
  titleEs: string
  category:
    | "Cariology"
    | "Endodontics"
    | "Periodontics"
    | "Orthodontics"
    | "Surgery"
    | "Prosthodontics"
    | "Trauma"
  defaultConditions: readonly string[]
}

export const WHO_ICD10_DENTAL_CATALOG: readonly Icd10DentalCode[] = [
  {
    code: "K02.1",
    titleEn: "Caries of dentine",
    titleEs: "Caries de la dentina",
    category: "Cariology",
    defaultConditions: ["CAR", "RES_REQ"],
  },
  {
    code: "K02.0",
    titleEn: "Caries limited to enamel",
    titleEs: "Caries limitada al esmalte",
    category: "Cariology",
    defaultConditions: [],
  },
  {
    code: "K04.0",
    titleEn: "Pulpitis",
    titleEs: "Pulpitis",
    category: "Endodontics",
    defaultConditions: ["ENDO"],
  },
  {
    code: "K04.7",
    titleEn: "Periapical abscess without sinus",
    titleEs: "Absceso periapical sin fístula",
    category: "Endodontics",
    defaultConditions: [],
  },
  {
    code: "K05.1",
    titleEn: "Chronic gingivitis",
    titleEs: "Gingivitis crónica",
    category: "Periodontics",
    defaultConditions: [],
  },
  {
    code: "K05.3",
    titleEn: "Chronic periodontitis",
    titleEs: "Periodontitis crónica",
    category: "Periodontics",
    defaultConditions: [],
  },
  {
    code: "K07.2",
    titleEn: "Anomalies of dental arch relationship (Malocclusion)",
    titleEs: "Anomalías de la relación entre arcos (Maloclusión)",
    category: "Orthodontics",
    defaultConditions: [],
  },
  {
    code: "K07.3",
    titleEn: "Anomalies of tooth position (Crowding / Diastema)",
    titleEs: "Anomalías de posición dental (Apiñamiento / Diastema)",
    category: "Orthodontics",
    defaultConditions: ["ORTHO_BRK", "DIASTEMA"],
  },
  {
    code: "K01.1",
    titleEn: "Impacted teeth",
    titleEs: "Dientes impactados / retenidos",
    category: "Surgery",
    defaultConditions: ["IMPACTED"],
  },
  {
    code: "K08.1",
    titleEn: "Loss of teeth due to extraction or periodontal disease",
    titleEs: "Pérdida de dientes por extracción o enfermedad periodontal",
    category: "Prosthodontics",
    defaultConditions: ["EXT", "BRIDGE"],
  },
  {
    code: "K08.3",
    titleEn: "Retained dental root",
    titleEs: "Raíz dental retenida",
    category: "Surgery",
    defaultConditions: ["ROOT_REM"],
  },
  {
    code: "S02.5",
    titleEn: "Fracture of tooth",
    titleEs: "Fractura dental",
    category: "Trauma",
    defaultConditions: ["CRN_REQ"],
  },
] as const

export function findDefaultIcd10ForCondition(conditionCode?: string | null): string | null {
  if (!conditionCode) return null
  const upper = conditionCode.trim().toUpperCase()
  const match = WHO_ICD10_DENTAL_CATALOG.find((item) =>
    item.defaultConditions.includes(upper)
  )
  return match?.code ?? null
}

export interface RickettsNormDefinition {
  key: string
  dbField: string
  labelEn: string
  labelEs: string
  unit: "°" | "mm"
  normValue: number
  tolerance: number
}

export const RICKETTS_11_CORE_NORMS: readonly RickettsNormDefinition[] = [
  { key: "facial_axis", dbField: "lj_facial_axis_actual", labelEn: "Facial Axis", labelEs: "Eje Facial", unit: "°", normValue: 90.0, tolerance: 3.0 },
  { key: "facial_depth", dbField: "lj_facial_profile_actual", labelEn: "Facial Depth", labelEs: "Profundidad Facial", unit: "°", normValue: 87.0, tolerance: 3.0 },
  { key: "mandibular_plane", dbField: "lj_mandibular_plane_actual", labelEn: "Mandibular Plane", labelEs: "Plano Mandibular", unit: "°", normValue: 26.0, tolerance: 4.0 },
  { key: "lower_face_height", dbField: "lj_inferior_face_height_actual", labelEn: "Lower Face Height", labelEs: "Altura Facial Inferior", unit: "°", normValue: 47.0, tolerance: 4.0 },
  { key: "mandibular_arc", dbField: "lj_mandibular_arc_actual", labelEn: "Mandibular Arc", labelEs: "Arco Mandibular", unit: "°", normValue: 26.0, tolerance: 4.0 },
  { key: "facial_convexity", dbField: "uj_facial_convexity_actual", labelEn: "Facial Convexity (Point A)", labelEs: "Convexidad Facial (Punto A)", unit: "mm", normValue: 2.0, tolerance: 2.0 },
  { key: "maxillary_depth", dbField: "uj_maxillary_depth_actual", labelEn: "Maxillary Depth", labelEs: "Profundidad Maxilar", unit: "°", normValue: 90.0, tolerance: 3.0 },
  { key: "incisor_apo", dbField: "incisor_lower_a_apo_actual", labelEn: "Lower Incisor to A-Po", labelEs: "Incisivo Inferior a A-Po", unit: "mm", normValue: 1.0, tolerance: 2.0 },
  { key: "incisor_incl", dbField: "incisor_lower_inclination_actual", labelEn: "Lower Incisor Inclination", labelEs: "Inclinación Incisivo Inf.", unit: "°", normValue: 22.0, tolerance: 4.0 },
  { key: "interincisal", dbField: "angle_interincisal_actual", labelEn: "Interincisal Angle", labelEs: "Ángulo Interincisivo", unit: "°", normValue: 130.0, tolerance: 6.0 },
  { key: "lower_lip_e", dbField: "lower_lip_protection_actual", labelEn: "Lower Lip to E-Plane", labelEs: "Labio Inferior a Plano E", unit: "mm", normValue: -2.0, tolerance: 2.0 },
] as const
