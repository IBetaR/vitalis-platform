# Changelog

All notable changes to **Vitalis Platform** follow [SemVer 2.0.0](https://semver.org/) and [Conventional Commits](https://www.conventionalcommits.org/).

## [v0.1.0-beta.6] - 2026-12-02

### Features
- feat(financial): implement canonical billing anchor resolution and ledger reconciliation (`b0b8e45`)
- feat: add unified reports shared module with types and report generation functions (`9461605`)

## [v0.1.0-beta.5] - 2026-12-01

### Features
- feat(dental): add sessions tab and related localization (`63631c8`)

## [v0.1.0-beta.4] - 2026-12-01

### Features
- feat: add interactive services workflow component with carousel functionality (`2428199`)
- feat(ui): upgrade 3-tier clinical icon system, brand logos, and button/surface styles (`f655b36`)

### Fixes
- fix(user-menu): improve button styling and ensure proper translation usage (`c95eb23`)
- fix(tests): update scheduledAt to use dynamic date for improved test reliability (`4a6f4ac`)

## [v0.1.0-beta.3] - 2026-12-01

### Features
- feat(dental,ui): achieve ISO/Android dental suite parity, global design tokens, and viewport-fitted landing (`c4a82d9`)
- feat(docs): add comprehensive release runbook for versioning and CI/CD processes (`2a39127`)

## [v0.1.0-beta.2] - 2026-11-30

### Features
- feat(release): enhance CI workflow with manual trigger inputs for release channel and version bump type feat: update version to v0.1.0-alpha.5 and enhance changelog with recent features and fixes chore: remove outdated release and versioning guide document docs: add comprehensive release, versioning, and multi-environment runbook (`e763e6c`)

### Other
- chore(release): resolve conflict markers and set v0.1.0-beta.1 (`a8521fe`)
- chore(release): v0.1.0 [skip ci] (`9e6bede`)

## [v0.1.0-alpha.5] - 2026-11-30

### Features
- feat(release): configure git user for automated commits and rebase before push (`3c78409`)
- feat(release): enhance release script with environment handling and tag existence check (`38ff4a5`)
- feat(appointments): add service type options and validation for past appointments (`5ab822f`)
- feat: specify pnpm version in CI workflow (`8889318`)
- feat: update version to v0.1.0-alpha.4 and enhance changelog with new features and fixes (`6ae75dc`)
- feat(dental-reports): add dental report schema and migration for ISO 3950 compliance (`0304208`)
- feat: update version to v0.1.0-alpha.3 and enhance changelog with new features and fixes (`0d4c613`)
- feat: enhance patient psychology and directory pages with internationalization support and access control (`1c2307b`)
- feat: update version to v0.1.0-alpha.2 and enhance changelog with new features and fixes (`38bd5fa`)
- feat(docs): add Mobile-First Typography, Icon & Touch-Target Guide (`cc105ce`)
- feat(release,footer,docs): refactor zero-churn versioning, upgrade SiteFooter, and cut v0.1.0-alpha.1 (`fa58925`)
- feat: implement SemVer 2.0.0 support with channel resolution and feature flags (`23645ca`)
- feat(notifications): refactor notification fetching to use server-side loader and improve performance (`70af723`)
- feat(notifications): integrate notifications page into dashboard navigation and update translations (`5311db7`)
- feat(appointments,notifications): add 24h automatic reminders and specialist manual reminder action (`5d44959`)
- feat(theme,landing,icons): adopt clinical OKLCH theme and upgrade multi-professional SaaS landing page (`25d5f01`)
- feat(loyalty,notifications): add post-completion thank-you invites, care tier ranking, and automatic voucher rewards (`496f0af`)
- feat(questionnaires): implement universal questionnaire, feedback, and FAQ triage engine (`92ef1b9`)
- feat(appointments): update appointment cancellation logic to set transaction status and handle financial transactions appropriately (`6e1236b`)
- feat(appointments): implement appointment cancellation flow with zero fee reset and notification alerts (`f3b2373`)
- feat(notifications): implement internal-first notifications core with shadcn AI Elements UI (`349fe38`)
- feat(auth,billing,i18n): align auth icons with VitalisIcon, modernize ClinicalPaymentDialog, and localize dental-quotes errors (`4ed4e10`)
- feat(consents,ui,i18n): extract responsive consent dialogs and add action-impact confirmation alerts (`94c55dd`)
- feat(ui,navigation,dashboard): add responsive VitalisIcon system and unify custom module SVGs across app (`5f9d451`)
- feat(brand,landing,dental): add SVG brand/icon kit, refresh landing page, and fix DentalQuotesPanel Tab 4 layout overflow (`acf698c`)
- feat(settings): implement account and security settings page with password update functionality (`2aec001`)

### Fixes
- fix(notifications): update role checks to ensure proper type casting and enhance notification preferences handling (`cf3d51a`)

### Other
- chore: update build information with new commit hash and build time (`75ad197`)
- refactor(notifications,architecture): update roadmap to production blueprint, enhance architectural principles, and clarify integration strategies (`3e4de1e`)
- refactor(dental,ui,i18n): modularize OdontologyView suite tabs into dedicated components (`b86b58e`)

## [v0.1.0-alpha.4] - 2026-11-30

### Features
- feat(dental-reports): add dental report schema and migration for ISO 3950 compliance (`0304208`)
- feat: update version to v0.1.0-alpha.3 and enhance changelog with new features and fixes (`0d4c613`)
- feat: enhance patient psychology and directory pages with internationalization support and access control (`1c2307b`)
- feat: update version to v0.1.0-alpha.2 and enhance changelog with new features and fixes (`38bd5fa`)
- feat(docs): add Mobile-First Typography, Icon & Touch-Target Guide (`cc105ce`)
- feat(release,footer,docs): refactor zero-churn versioning, upgrade SiteFooter, and cut v0.1.0-alpha.1 (`fa58925`)
- feat: implement SemVer 2.0.0 support with channel resolution and feature flags (`23645ca`)
- feat(notifications): refactor notification fetching to use server-side loader and improve performance (`70af723`)
- feat(notifications): integrate notifications page into dashboard navigation and update translations (`5311db7`)
- feat(appointments,notifications): add 24h automatic reminders and specialist manual reminder action (`5d44959`)
- feat(theme,landing,icons): adopt clinical OKLCH theme and upgrade multi-professional SaaS landing page (`25d5f01`)
- feat(loyalty,notifications): add post-completion thank-you invites, care tier ranking, and automatic voucher rewards (`496f0af`)
- feat(questionnaires): implement universal questionnaire, feedback, and FAQ triage engine (`92ef1b9`)
- feat(appointments): update appointment cancellation logic to set transaction status and handle financial transactions appropriately (`6e1236b`)
- feat(appointments): implement appointment cancellation flow with zero fee reset and notification alerts (`f3b2373`)
- feat(notifications): implement internal-first notifications core with shadcn AI Elements UI (`349fe38`)
- feat(auth,billing,i18n): align auth icons with VitalisIcon, modernize ClinicalPaymentDialog, and localize dental-quotes errors (`4ed4e10`)
- feat(consents,ui,i18n): extract responsive consent dialogs and add action-impact confirmation alerts (`94c55dd`)
- feat(ui,navigation,dashboard): add responsive VitalisIcon system and unify custom module SVGs across app (`5f9d451`)
- feat(brand,landing,dental): add SVG brand/icon kit, refresh landing page, and fix DentalQuotesPanel Tab 4 layout overflow (`acf698c`)
- feat(settings): implement account and security settings page with password update functionality (`2aec001`)
- feat(auth): add OAuth/recovery callback, password update flow, and session security hardening (`f58134a`)
- feat(practices): scope practice inventory and catalog seeding by clinical specialty (`45099bb`)
- feat(patient-portal): restore patient navigation, auto-link patient accounts, and redesign portal with shadcn/ui (`300b608`)
- feat: enhance appointment management with patient decision handling and role-based filters (`0d0c625`)

### Fixes
- fix(notifications): update role checks to ensure proper type casting and enhance notification preferences handling (`cf3d51a`)
- fix: update background color classes for ClinicalRecordSummaryCard and PatientsListPanel components (`f64b8b7`)

### Other
- chore: update build information with new commit hash and build time (`75ad197`)
- refactor(notifications,architecture): update roadmap to production blueprint, enhance architectural principles, and clarify integration strategies (`3e4de1e`)
- refactor(dental,ui,i18n): modularize OdontologyView suite tabs into dedicated components (`b86b58e`)

## [v0.1.0-alpha.3] - 2026-11-29

### Features
- feat: enhance patient psychology and directory pages with internationalization support and access control (`1c2307b`)
- feat: update version to v0.1.0-alpha.2 and enhance changelog with new features and fixes (`38bd5fa`)
- feat(docs): add Mobile-First Typography, Icon & Touch-Target Guide (`cc105ce`)
- feat(release,footer,docs): refactor zero-churn versioning, upgrade SiteFooter, and cut v0.1.0-alpha.1 (`fa58925`)
- feat: implement SemVer 2.0.0 support with channel resolution and feature flags (`23645ca`)
- feat(notifications): refactor notification fetching to use server-side loader and improve performance (`70af723`)
- feat(notifications): integrate notifications page into dashboard navigation and update translations (`5311db7`)
- feat(appointments,notifications): add 24h automatic reminders and specialist manual reminder action (`5d44959`)
- feat(theme,landing,icons): adopt clinical OKLCH theme and upgrade multi-professional SaaS landing page (`25d5f01`)
- feat(loyalty,notifications): add post-completion thank-you invites, care tier ranking, and automatic voucher rewards (`496f0af`)
- feat(questionnaires): implement universal questionnaire, feedback, and FAQ triage engine (`92ef1b9`)
- feat(appointments): update appointment cancellation logic to set transaction status and handle financial transactions appropriately (`6e1236b`)
- feat(appointments): implement appointment cancellation flow with zero fee reset and notification alerts (`f3b2373`)
- feat(notifications): implement internal-first notifications core with shadcn AI Elements UI (`349fe38`)
- feat(auth,billing,i18n): align auth icons with VitalisIcon, modernize ClinicalPaymentDialog, and localize dental-quotes errors (`4ed4e10`)
- feat(consents,ui,i18n): extract responsive consent dialogs and add action-impact confirmation alerts (`94c55dd`)
- feat(ui,navigation,dashboard): add responsive VitalisIcon system and unify custom module SVGs across app (`5f9d451`)
- feat(brand,landing,dental): add SVG brand/icon kit, refresh landing page, and fix DentalQuotesPanel Tab 4 layout overflow (`acf698c`)
- feat(settings): implement account and security settings page with password update functionality (`2aec001`)
- feat(auth): add OAuth/recovery callback, password update flow, and session security hardening (`f58134a`)
- feat(practices): scope practice inventory and catalog seeding by clinical specialty (`45099bb`)
- feat(patient-portal): restore patient navigation, auto-link patient accounts, and redesign portal with shadcn/ui (`300b608`)
- feat: enhance appointment management with patient decision handling and role-based filters (`0d0c625`)

### Fixes
- fix(notifications): update role checks to ensure proper type casting and enhance notification preferences handling (`cf3d51a`)
- fix: update background color classes for ClinicalRecordSummaryCard and PatientsListPanel components (`f64b8b7`)
- fix: update background color classes for financial analytics and recent clinical records tables (`315533c`)

### Other
- chore: update build information with new commit hash and build time (`75ad197`)
- refactor(notifications,architecture): update roadmap to production blueprint, enhance architectural principles, and clarify integration strategies (`3e4de1e`)
- refactor(dental,ui,i18n): modularize OdontologyView suite tabs into dedicated components (`b86b58e`)
- Refactor Specialist Dashboard and Stats Grid components with shadcn/ui integration (`56ec752`)

## [v0.1.0-alpha.2] - 2026-11-29

### Features
- feat(docs): add Mobile-First Typography, Icon & Touch-Target Guide (`cc105ce`)
- feat(release,footer,docs): refactor zero-churn versioning, upgrade SiteFooter, and cut v0.1.0-alpha.1 (`fa58925`)
- feat: implement SemVer 2.0.0 support with channel resolution and feature flags (`23645ca`)
- feat(notifications): refactor notification fetching to use server-side loader and improve performance (`70af723`)
- feat(notifications): integrate notifications page into dashboard navigation and update translations (`5311db7`)
- feat(appointments,notifications): add 24h automatic reminders and specialist manual reminder action (`5d44959`)
- feat(theme,landing,icons): adopt clinical OKLCH theme and upgrade multi-professional SaaS landing page (`25d5f01`)
- feat(loyalty,notifications): add post-completion thank-you invites, care tier ranking, and automatic voucher rewards (`496f0af`)
- feat(questionnaires): implement universal questionnaire, feedback, and FAQ triage engine (`92ef1b9`)
- feat(appointments): update appointment cancellation logic to set transaction status and handle financial transactions appropriately (`6e1236b`)
- feat(appointments): implement appointment cancellation flow with zero fee reset and notification alerts (`f3b2373`)
- feat(notifications): implement internal-first notifications core with shadcn AI Elements UI (`349fe38`)
- feat(auth,billing,i18n): align auth icons with VitalisIcon, modernize ClinicalPaymentDialog, and localize dental-quotes errors (`4ed4e10`)
- feat(consents,ui,i18n): extract responsive consent dialogs and add action-impact confirmation alerts (`94c55dd`)
- feat(ui,navigation,dashboard): add responsive VitalisIcon system and unify custom module SVGs across app (`5f9d451`)
- feat(brand,landing,dental): add SVG brand/icon kit, refresh landing page, and fix DentalQuotesPanel Tab 4 layout overflow (`acf698c`)
- feat(settings): implement account and security settings page with password update functionality (`2aec001`)
- feat(auth): add OAuth/recovery callback, password update flow, and session security hardening (`f58134a`)
- feat(practices): scope practice inventory and catalog seeding by clinical specialty (`45099bb`)
- feat(patient-portal): restore patient navigation, auto-link patient accounts, and redesign portal with shadcn/ui (`300b608`)
- feat: enhance appointment management with patient decision handling and role-based filters (`0d0c625`)
- feat: enhance BillingAdjustmentsEditor with new UI components and styles (`7cddf3d`)
- feat: update application version and commit hash; enhance dental billing tests for stock management; add new messages for stock warnings and inventory movements in English and Spanish (`1520823`)

### Fixes
- fix(notifications): update role checks to ensure proper type casting and enhance notification preferences handling (`cf3d51a`)
- fix: update background color classes for ClinicalRecordSummaryCard and PatientsListPanel components (`f64b8b7`)
- fix: update background color classes for financial analytics and recent clinical records tables (`315533c`)

### Other
- chore: update build information with new commit hash and build time (`75ad197`)
- refactor(notifications,architecture): update roadmap to production blueprint, enhance architectural principles, and clarify integration strategies (`3e4de1e`)
- refactor(dental,ui,i18n): modularize OdontologyView suite tabs into dedicated components (`b86b58e`)
- Refactor Specialist Dashboard and Stats Grid components with shadcn/ui integration (`56ec752`)

## [v0.1.0-alpha.1] - 2026-11-28

### Features
- feat: implement SemVer 2.0.0 support with channel resolution and feature flags (`23645ca`)
- feat(notifications): refactor notification fetching to use server-side loader and improve performance (`70af723`)
- feat(notifications): integrate notifications page into dashboard navigation and update translations (`5311db7`)
- feat(appointments,notifications): add 24h automatic reminders and specialist manual reminder action (`5d44959`)
- feat(theme,landing,icons): adopt clinical OKLCH theme and upgrade multi-professional SaaS landing page (`25d5f01`)
- feat(loyalty,notifications): add post-completion thank-you invites, care tier ranking, and automatic voucher rewards (`496f0af`)
- feat(questionnaires): implement universal questionnaire, feedback, and FAQ triage engine (`92ef1b9`)
- feat(appointments): update appointment cancellation logic to set transaction status and handle financial transactions appropriately (`6e1236b`)
- feat(appointments): implement appointment cancellation flow with zero fee reset and notification alerts (`f3b2373`)
- feat(notifications): implement internal-first notifications core with shadcn AI Elements UI (`349fe38`)
- feat(auth,billing,i18n): align auth icons with VitalisIcon, modernize ClinicalPaymentDialog, and localize dental-quotes errors (`4ed4e10`)
- feat(consents,ui,i18n): extract responsive consent dialogs and add action-impact confirmation alerts (`94c55dd`)
- feat(ui,navigation,dashboard): add responsive VitalisIcon system and unify custom module SVGs across app (`5f9d451`)
- feat(brand,landing,dental): add SVG brand/icon kit, refresh landing page, and fix DentalQuotesPanel Tab 4 layout overflow (`acf698c`)
- feat(settings): implement account and security settings page with password update functionality (`2aec001`)
- feat(auth): add OAuth/recovery callback, password update flow, and session security hardening (`f58134a`)
- feat(practices): scope practice inventory and catalog seeding by clinical specialty (`45099bb`)
- feat(patient-portal): restore patient navigation, auto-link patient accounts, and redesign portal with shadcn/ui (`300b608`)
- feat: enhance appointment management with patient decision handling and role-based filters (`0d0c625`)
- feat: enhance BillingAdjustmentsEditor with new UI components and styles (`7cddf3d`)
- feat: update application version and commit hash; enhance dental billing tests for stock management; add new messages for stock warnings and inventory movements in English and Spanish (`1520823`)
- feat: add practice management view component and enhance database migration scripts (`872f321`)
- feat(patient-portal): enhance patient portal data retrieval with billing summaries and quotes (`64577c5`)

### Fixes
- fix(notifications): update role checks to ensure proper type casting and enhance notification preferences handling (`cf3d51a`)
- fix: update background color classes for ClinicalRecordSummaryCard and PatientsListPanel components (`f64b8b7`)
- fix: update background color classes for financial analytics and recent clinical records tables (`315533c`)

### Other
- chore: update build information with new commit hash and build time (`75ad197`)
- refactor(notifications,architecture): update roadmap to production blueprint, enhance architectural principles, and clarify integration strategies (`3e4de1e`)
- refactor(dental,ui,i18n): modularize OdontologyView suite tabs into dedicated components (`b86b58e`)
- Refactor Specialist Dashboard and Stats Grid components with shadcn/ui integration (`56ec752`)
