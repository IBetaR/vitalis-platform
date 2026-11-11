export type UserRole =
  | "SYSTEM_ADMIN"
  | "CLINICAL_DIRECTOR"
  | "PSYCHOLOGIST"
  | "CLINICAL_ASSISTANT"
  | "AUDITOR"
  | "CLIENT_VIEWER"

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  avatarUrl?: string
  createdAt: string
}