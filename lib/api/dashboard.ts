export async function getDashboardData() {
  return {
    financial_summary: {
      total_balance: 1450000.00,
      currency: "ARS",
      monthly_income: 380000.00,
      monthly_expenses: 95000.00,
    },
    kpis: [
      { label: "Pacientes Activos", value: "48", change: "+12%" },
      { label: "Sesiones este Mes", value: "164", change: "+8%" },
      { label: "Ingresos del Mes", value: "$380k", change: "+15%" },
      { label: "Informes Pendientes", value: "3", change: "-2" },
    ],
    inspection_summary: {
      total_intakes: 12,
      pending_review: 4,
    },
    recent_inspections: [
      { id: "1", patient_name: "Sofía Martínez", specialty: "PSYCHOLOGY", date: "2026-11-12", status: "PENDING" },
      { id: "2", patient_name: "Mateo Gómez", specialty: "DENTISTRY", date: "2026-11-11", status: "COMPLETED" },
    ],
    fleet_health: [
      { name: "Consultorio Principal (Clínica)", status: "Optimal", occupancy: "85%" },
      { name: "Consultorio Infantil", status: "Maintenance", occupancy: "40%" },
    ],
    low_stock_items: [
      { name: "Test WISC-V (Cuadernillos)", stock: 2, threshold: 5 },
      { name: "Insumos Odontológicos Descartables", stock: 10, threshold: 15 },
    ],
    recent_work_orders: [
      { id: "REC-001", patient: "Lucía Pérez", specialty: "PSYCHOLOGY", session: 4, date: "2026-11-12", status: "Finalizado" },
      { id: "REC-002", patient: "Carlos Ruiz", specialty: "GENERAL_MEDICINE", session: 1, date: "2026-11-11", status: "En Proceso" },
    ],
    warehouse_snapshot: [
      { specialty: "Psicología", active_records: 28 },
      { specialty: "Odontología", active_records: 14 },
      { specialty: "Medicina General", active_records: 6 },
    ],
    clients_overview: [
      { category: "Adultos", count: 30 },
      { category: "Infantojuvenil", count: 18 },
    ],
  }
}