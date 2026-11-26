-- Migration: Seed research-backed Psychology & General Medicine inventory/consumables/software templates
-- and scope dental chairside PPE/autoclave kit strictly to DENTISTRY so Psychologists only see
-- consumables and software tools inherent to Psychology & general clinical sessions.

begin;

-- 1. Refine chairside dental PPE/autoclave kit (contains saliva ejector, patient bib, autoclave pouches)
--    to DENTISTRY scope so it does not appear in Psychology practices.
update public.practice_inventory_items
   set specialty_scope = 'DENTISTRY',
       updated_at = timezone('utc', now())
 where practice_id is null
   and upper(sku) = 'PPE-STERIL-PCK'
   and upper(specialty_scope) = 'ALL';

-- 2. Seed research-backed Psychology & General Medicine global catalog templates (practice_id IS NULL)
insert into public.practice_inventory_items (
  practice_id, sku, name_en, name_es, category, item_type, specialty_scope,
  unit_of_measure, supplier_name, currency, unit_cost, markup_pct, suggested_unit_price,
  stock_quantity, min_stock_threshold, reorder_quantity, track_inventory,
  low_stock_price_multiplier, monthly_license_cost, estimated_monthly_uses, notes
) values
  -- PSYCHOLOGY & NEURODEVELOPMENT CONSUMABLES / ASSESSMENT PROTOCOLS
  (null, 'PSYCH-WAIS-WISC', 'Cognitive / Intelligence Scale Protocol (WAIS-IV / WISC-V / Raven)', 'Protocolo de Escala Cognitiva / Inteligencia (WAIS-IV / WISC-V / Raven)', 'GENERAL_CLINICAL', 'CONSUMABLE', 'PSYCHOLOGY', 'UNIT', 'Pearson / TEA Ediciones', 'USD', 8.50, 50.00, 12.75, 40, 10, 20, true, 1.00, null, null, 'Licensed printed or digital record form for cognitive assessment battery'),
  (null, 'PSYCH-MMPI-BDI', 'Personality & Clinical Inventory Sheet (MMPI-2 / BDI-II / BAI)', 'Hoja de Inventario Clínico y Personalidad (MMPI-2 / BDI-II / BAI)', 'GENERAL_CLINICAL', 'CONSUMABLE', 'PSYCHOLOGY', 'UNIT', 'Pearson / Paidós', 'USD', 5.00, 50.00, 7.50, 60, 15, 30, true, 1.00, null, null, 'Standardized psychometric depression, anxiety, or personality inventory sheet'),
  (null, 'PSYCH-WORKBOOK-KIT', 'CBT / Psychoeducation Printed Workbook & Intake Folder', 'Cuadernillo Terapéutico TCC / Psicoeducación y Carpeta de Admisión', 'GENERAL_CLINICAL', 'CONSUMABLE', 'PSYCHOLOGY', 'KIT', 'Clinical Print Supply', 'USD', 3.50, 60.00, 5.60, 80, 15, 40, true, 1.00, null, null, 'Patient worksheets, mood logs, and structured homework binder'),
  (null, 'PSYCH-PLAY-ART-MAT', 'Child / Adolescent Art & Play Therapy Consumables Kit', 'Kit de Materiales de Arte y Terapia de Juego (Infanto-Juvenil)', 'GENERAL_CLINICAL', 'CONSUMABLE', 'PSYCHOLOGY', 'KIT', 'Therapy Supply', 'USD', 4.50, 55.00, 6.98, 50, 10, 25, true, 1.00, null, null, 'Drawing sheets, modeling clay, markers, and projective therapy consumables'),
  (null, 'SW-TELEHEALTH-HIPAA', 'Encrypted Telehealth Video-Therapy Platform License', 'Licencia de Plataforma de Telepsicología y Videoconsulta Encriptada', 'SOFTWARE_DIGITAL', 'SOFTWARE_FEE', 'PSYCHOLOGY', 'SESSION', 'Doxy / SimplePractice / Zoom Healthcare', 'USD', 2.50, 40.00, 3.50, 0, 0, 0, false, 1.00, 75.00, 30, 'Amortized HIPAA-compliant video consultation platform fee per session'),
  (null, 'SW-PSYCH-SCORING', 'Digital Psychometric Scoring & Report Platform (Q-global / TEAcorrige)', 'Plataforma Digital de Corrección Psicométrica (Q-global / TEAcorrige)', 'SOFTWARE_DIGITAL', 'SOFTWARE_FEE', 'PSYCHOLOGY', 'SESSION', 'Pearson Q-global / TEA', 'USD', 4.00, 45.00, 5.80, 0, 0, 0, false, 1.00, 120.00, 30, 'Automated psychometric scoring and standardized clinical report generation'),

  -- GENERAL MEDICINE CONSUMABLES
  (null, 'MED-EXAM-CONSUM', 'Outpatient Exam Consumables Pack (Gloves, Depressors, Gauze, Swabs)', 'Kit de Insumos de Consulta Médica (Guantes, Bajalenguas, Gasa, Alcohol)', 'GENERAL_CLINICAL', 'CONSUMABLE', 'GENERAL_MEDICINE', 'SESSION', 'Medical Supply', 'USD', 3.00, 60.00, 4.80, 120, 25, 60, true, 1.00, null, null, 'Standard outpatient physical examination consumables per visit'),
  (null, 'MED-ECG-ELECTRODES', 'Disposable ECG Electrodes & Ultrasound Gel Dose', 'Electrodos Descartables de ECG y Dosis de Gel Conductor', 'DIAGNOSTICS_IMAGING', 'CONSUMABLE', 'GENERAL_MEDICINE', 'SESSION', '3M / Ambu', 'USD', 4.20, 65.00, 6.93, 80, 15, 40, true, 1.05, null, null, 'Single-use ECG monitoring electrodes and conductive gel allocation')
on conflict do nothing;

commit;
