# 🛡️ Practitioner Credentials & Legal Validation Framework

# Marco de Credenciales y Validación Legal de Especialistas

## 🇪🇸 [ESPAÑOL]

### 1. Resumen Ejecutivo

Para garantizar la **confiabilidad clínica, seguridad institucional y el cumplimiento normativo internacional** en **Vitalis Platform**, cada especialista (psicólogos, médicos, odontólogos, etc.) debe contar con un registro verificado de sus credenciales profesionales, habilitaciones ministeriales y colegiaturas gremiales (ej. **Federación de Psicólogos de Venezuela - FPV** o el **Servicio Autónomo de Contraloría Sanitaria - SACS** del MPPS).

### 2. Arquitectura de Seguridad y Trazabilidad

El sistema almacena las licencias profesionales vinculadas directamente a la tabla `profiles`, permitiendo:

- **Trazabilidad de Validez:** Estados estrictos mediante ENUMs (`PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`, `EXPIRED`).
- **Verificación Externa:** Enlaces directos a portales gubernamentales oficiales (ej. `http://www.sacs.gob.ve`) y resguardos digitales de documentos en Supabase Storage.
- **Integridad en Informes Clínicos:** Los reportes generados (como el informe psicológico U.C.V.) incorporan automáticamente los datos de la matrícula vigente en la firma profesional.

### 3. Diagrama de Secuencia: Flujo de Validación de Licencia

```mermaid
sequenceDiagram
    autonumber
    actor Especialista
    participant Platform as Vitalis Platform
    participant Storage as Supabase Storage
    participant DB as Base de Datos (Supabase)
    participant SACS as Portal Oficial (Ej. SACS / MPPS)

    Especialista->>Platform: Sube PDF de constancia ministerial y código
    Platform->>Storage: Almacena constancia escaneada (document_url)
    Platform->>DB: Registra credencial con estado 'PENDING_VERIFICATION'
    Note over DB,SACS: Auditoría y Verificación Cruzada
    Platform->>SACS: Valida autenticidad mediante verification_url
    SACS-->>Platform: Confirma validez de Tomo, Folio y Matrícula
    Platform->>DB: Actualiza estado a 'VERIFIED' (verified_at)
    Platform-->>Especialista: Credencial Habilitada para Firmar Expedientes
```

## 🇬🇧 [ENGLISH]

### 1. Executive Summary

To ensure **clinical reliability, institutional security, and international regulatory compliance** within **Vitalis Platform**, every healthcare practitioner must maintain a verified record of their professional credentials, ministerial licenses, and association memberships (e.g., **Federation of Psychologists of Venezuela - FPV** or the **Autonomous Health Audit Service - SACS** under the Ministry of Health).

### 2. Security & Traceability Architecture

The platform links practitioner licenses directly to the `profiles` table, enabling:

- **Validity Traceability:** Strict state management via ENUMs (`PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`, `EXPIRED`).
- **External Verification:** Direct links to official government portals (e.g., `http://www.sacs.gob.ve`) and secure digital document archiving in Supabase Storage.
- **Clinical Report Integrity:** Generated reports automatically incorporate active license credentials into the professional signature block.

### 3. Sequence Diagram: License Validation Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Practitioner
    participant Platform as Vitalis Platform
    participant Storage as Supabase Storage
    participant DB as Database (Supabase)
    participant SACS as Official Portal (e.g. SACS / MPPS)

    Practitioner->>Platform: Uploads ministerial certificate PDF & code
    Platform->>Storage: Stores scanned certificate (document_url)
    Platform->>DB: Inserts credential with 'PENDING_VERIFICATION' status
    Note over DB,SACS: Audit & Cross-Validation
    Platform->>SACS: Validates authenticity via verification_url
    SACS-->>Platform: Confirms Tomo, Folio & License validity
    Platform->>DB: Updates status to 'VERIFIED' (verified_at)
    Platform-->>Practitioner: Credential Enabled for Clinical Signing
```