import type { UserRole } from "@/lib/types/user"

export const USER_ROLES: { value: UserRole; label: string }[] = [
  { value: "SYSTEM_ADMIN", label: "System Admin" },
  { value: "CLINICAL_DIRECTOR", label: "Clinical Director" },
  { value: "FINANCE_ADMIN", label: "Finance Admin" },
  { value: "PSYCHOLOGIST", label: "Psychologist" },
  { value: "PHYSICIAN", label: "Physician" },
  { value: "DENTIST", label: "Dentist" },
  { value: "ORTHODONTIST", label: "Orthodontist" },
  { value: "ODONTOLOGIST", label: "Odontologist" },
  { value: "CLINICAL_ASSISTANT", label: "Clinical Assistant" },
  { value: "AUDITOR", label: "Auditor" },
  { value: "CLIENT_VIEWER", label: "Client Viewer" },
  { value: "PATIENT", label: "Patient Portal" },
]

export const USER_ROLE_STYLES: Record<UserRole, string> = {
  SYSTEM_ADMIN:
    "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  CLINICAL_DIRECTOR:
    "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  FINANCE_ADMIN:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  PSYCHOLOGIST:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  PHYSICIAN: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  DENTIST: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  ORTHODONTIST:
    "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  ODONTOLOGIST:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  CLINICAL_ASSISTANT:
    "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
  AUDITOR: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  CLIENT_VIEWER:
    "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300",
  PATIENT:
    "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
}
